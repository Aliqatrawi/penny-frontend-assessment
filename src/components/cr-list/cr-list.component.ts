import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { CrApiService } from '../../api/cr-api.service';
import { SessionService } from '../../session/session.service';
import { CrStatus, CrSummary } from '../../models/cr.models';
import { idle, loading, ViewState } from '../../common/view-state';
import { formatMoney } from '../../common/money.util';
import { ReviewLabelPipe } from '../../common/review-label.pipe';

@Component({
	selector: 'app-cr-list',
	standalone: true,
	imports: [CommonModule, ReviewLabelPipe],
	templateUrl: './cr-list.component.html',
})
export class CrListComponent implements OnInit {
	@Input() selectedId: string | null = null;
	@Output() select = new EventEmitter<string>();
	private loadVersion = 0;

	readonly formatMoney = formatMoney;
	state: ViewState<CrSummary[]> = idle();
	statusFilter: CrStatus | 'ALL' = 'ALL';
	readonly statuses: (CrStatus | 'ALL')[] = [
		'ALL',
		'DRAFT',
		'SUBMITTED',
		'PENDING_APPROVAL',
		'APPROVED',
		'APPLIED',
		'REJECTED',
		'CANCELLED',
	];

	constructor(private readonly api: CrApiService, private readonly session: SessionService) {}

	ngOnInit(): void {
		void this.load();
	}

	async load(): Promise<void> {
		const version = ++this.loadVersion;
		this.state = loading();
		let nextState: ViewState<CrSummary[]>;
		try {
			const rows = await this.api.listChangeRequests(this.session.user);
			nextState = { status: rows.length ? 'loaded' : 'empty', data: rows };
		} catch (err) {
			nextState = { status: 'error', data: null, error: (err as Error).message };
		}
		if (version === this.loadVersion) this.state = nextState;
	}

	onFilterChange(value: string): void {
		this.statusFilter = value as CrStatus | 'ALL';
	}

	/** Rows to render, after applying the active status filter. */
	get visibleRows(): CrSummary[] {
		const rows = this.state.data ?? [];
		return this.statusFilter === 'ALL' ? rows : rows.filter((row) => row.status === this.statusFilter);
	}
}
