import { Component, EventEmitter, Input, OnDestroy, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { CrApiService } from '../../api/cr-api.service';
import { SessionService } from '../../session/session.service';
import { CrDetail, LineItem, ReqUser, TimelineEntry } from '../../models/cr.models';
import { idle, loading, ViewState } from '../../common/view-state';
import { computeDiff, DiffRow } from '../diff.util';
import { formatMoney } from '../../common/money.util';
import { canApprovePolicy } from '../../common/permissions';
import { ReviewLabelPipe } from '../../common/review-label.pipe';

@Component({
	selector: 'app-cr-detail',
	standalone: true,
	imports: [CommonModule, ReactiveFormsModule, ReviewLabelPipe],
	templateUrl: './cr-detail.component.html',
})
export class CrDetailComponent implements OnDestroy {
	@Output() reviewFinished = new EventEmitter<void>();
	private requestId!: string;
	private loadVersion = 0;
	private readonly pendingReviews = new Set<string>();

	@Input() set id(value: string) {
		if (value === this.requestId) return;
		this.requestId = value;
		this.rejectControl.reset();
		void this.load();
	}

	get id(): string {
		return this.requestId;
	}

	state: ViewState<CrDetail> = idle();
	actionError?: string;
	readonly rejectControl = new FormControl('', {
		nonNullable: true,
		validators: [Validators.required, Validators.pattern(/\S/)],
	});

	constructor(private readonly api: CrApiService, private readonly session: SessionService) {}

	ngOnDestroy(): void {
		this.loadVersion++;
	}

	load(): Promise<void> {
		this.loadVersion++;
		this.state = loading();
		this.actionError = undefined;
		return this.refreshDetail();
	}

	private isCurrent(version: number, user: ReqUser): boolean {
		return version === this.loadVersion && user === this.session.user;
	}

	private async refreshDetail(): Promise<void> {
		const version = this.loadVersion;
		const user = this.session.user;
		let nextState: ViewState<CrDetail>;
		try {
			const detail = await this.api.getChangeRequest(user, this.id);
			nextState = { status: 'loaded', data: detail };
		} catch (err) {
			nextState = { status: 'error', data: null, error: (err as Error).message };
		}
		if (this.isCurrent(version, user)) {
			this.state = nextState;
			if (nextState.data && nextState.data.status !== 'PENDING_APPROVAL') this.rejectControl.reset();
		}
	}

	get detail(): CrDetail | null {
		return this.state.data;
	}

	get diff(): DiffRow[] {
		return this.detail ? computeDiff(this.detail.baselineLineItems, this.detail.proposedLineItems) : [];
	}

	/** Approval timeline, oldest-first. */
	get timeline(): TimelineEntry[] {
		return [...(this.detail?.audit ?? [])].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
	}

	/** Whether the current user may approve the loaded CR. */
	get canApprove(): boolean {
		const detail = this.detail;
		const user = this.session.user;
		return detail?.status === 'PENDING_APPROVAL' && detail.orgCode === user.orgCode && canApprovePolicy(user);
	}

	get canReject(): boolean {
		return this.canApprove;
	}

	get submitting(): boolean {
		return this.pendingReviews.has(this.id);
	}

	get showReasonError(): boolean {
		return this.rejectControl.touched && this.rejectControl.invalid;
	}

	fmt(amount: number): string {
		return this.detail ? formatMoney(amount, this.detail.currency) : String(amount);
	}

	formatLineItem(item?: LineItem): string {
		return item ? `${item.description} · ${item.quantity} × ${this.fmt(item.unitPrice)}` : '—';
	}

	approve(): Promise<void> {
		return this.submit('approve');
	}

	reject(): Promise<void> {
		return this.submit('reject');
	}

	private async submit(action: 'approve' | 'reject'): Promise<void> {
		if (this.submitting || !this.canApprove) return;
		if (action === 'reject' && this.rejectControl.invalid) {
			this.rejectControl.markAsTouched();
			return;
		}

		const user = this.session.user;
		const id = this.id;
		const version = this.loadVersion;
		this.pendingReviews.add(id);
		this.actionError = undefined;
		const at = new Date().toISOString();
		try {
			const updated =
				action === 'approve' ? await this.api.approve(user, id, at) : await this.api.reject(user, id, at, this.rejectControl.value.trim());
			if (this.isCurrent(version, user)) {
				this.state = { status: 'loaded', data: updated };
				this.rejectControl.reset();
			}
		} catch (err) {
			if (this.isCurrent(version, user)) {
				const decision = action === 'approve' ? 'approval' : 'rejection';
				this.actionError = `Could not confirm the ${decision} response (${(err as Error).message}).`;
				// A failed response can follow a saved decision. Read its status before allowing a retry.
				await this.refreshDetail();
			}
		} finally {
			this.pendingReviews.delete(id);
			this.reviewFinished.emit();
		}
	}
}
