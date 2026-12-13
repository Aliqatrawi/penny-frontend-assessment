import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { CrApiService } from '../../api/cr-api.service';
import { SessionService } from '../../session/session.service';
import { CrDetail, LineItem, TimelineEntry } from '../../models/cr.models';
import { idle, loading, ViewState } from '../../common/view-state';
import { computeDiff, DiffRow } from '../diff.util';
import { formatMoney } from '../../common/money.util';
import { canApprovePolicy } from '../../common/permissions';

@Component({
	selector: 'app-cr-detail',
	standalone: true,
	imports: [CommonModule, ReactiveFormsModule],
	templateUrl: './cr-detail.component.html',
})
export class CrDetailComponent {
	private requestId!: string;
	private loadVersion = 0;

	@Input() set id(value: string) {
		if (value === this.requestId) return;
		this.requestId = value;
		void this.load();
	}

	get id(): string {
		return this.requestId;
	}

	state: ViewState<CrDetail> = idle();
	submitting = false;
	actionError?: string;
	// TODO: add validation so the form is invalid until a reason is entered.
	rejectControl = new FormControl('', { nonNullable: true });

	constructor(private readonly api: CrApiService, private readonly session: SessionService) {}

	async load(): Promise<void> {
		const version = ++this.loadVersion;
		this.state = loading();
		this.actionError = undefined;
		this.rejectControl.reset();
		let nextState: ViewState<CrDetail>;
		try {
			const detail = await this.api.getChangeRequest(this.session.user, this.id);
			nextState = { status: 'loaded', data: detail };
		} catch (err) {
			nextState = { status: 'error', data: null, error: (err as Error).message };
		}
		// An earlier request can finish after the user has selected another one.
		if (version === this.loadVersion) this.state = nextState;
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

	fmt(amount: number): string {
		return this.detail ? formatMoney(amount, this.detail.currency) : String(amount);
	}

	formatLineItem(item?: LineItem): string {
		return item ? `${item.description} · ${item.quantity} × ${this.fmt(item.unitPrice)}` : '—';
	}

	async approve(): Promise<void> {
		// TODO: perform the approve action through the API and reflect the outcome in the view.
		throw new Error('approve() not implemented');
	}

	async reject(): Promise<void> {
		// TODO: require a valid rejectControl, then perform the reject action through the API and
		//       reflect the outcome in the view.
		throw new Error('reject() not implemented');
	}
}
