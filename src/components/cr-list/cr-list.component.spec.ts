import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CrApiService } from '../../api/cr-api.service';
import { CrListComponent } from './cr-list.component';
import { SessionService } from '../../session/session.service';
import { summaries, users } from '../../api/fixtures';
import { CrSummary, ReqUser } from '../../models/cr.models';

async function render(user: ReqUser): Promise<ComponentFixture<CrListComponent>> {
	TestBed.inject(SessionService).user = user;
	const fixture = TestBed.createComponent(CrListComponent);
	fixture.detectChanges(); // ngOnInit -> load()
	await fixture.whenStable();
	fixture.detectChanges(); // render the loaded/empty state
	return fixture;
}

describe('CrListComponent', () => {
	beforeEach(async () => {
		await TestBed.configureTestingModule({ imports: [CrListComponent] }).compileComponents();
	});

	it('renders a row per change request in the user org', async () => {
		const fixture = await render(users.approver);
		expect(fixture.nativeElement.querySelectorAll('.cr-list__row').length).toBe(3); // org-alpha: CR-1, CR-2, CR-3
		const firstRow: HTMLTableRowElement = fixture.nativeElement.querySelector('.cr-list__row');
		expect(firstRow.querySelector('.cr-status').textContent).toBe('Pending approval');
		expect(firstRow.querySelector('.amount').textContent).toBe('USD 500.00');
	});

	it('shows the empty state when the org has no change requests', async () => {
		const fixture = await render({ id: 'x', orgCode: 'org-empty', policies: ['cr_r_o'] });
		expect(fixture.nativeElement.querySelector('.cr-list__empty')).not.toBeNull();
		expect(fixture.nativeElement.querySelector('.cr-list__table')).toBeNull();
	});

	it('filters the table, shows when no rows match, and restores all rows', async () => {
		const orgRows = summaries.filter((row) => row.orgCode === users.approver.orgCode);
		jest.spyOn(TestBed.inject(CrApiService), 'listChangeRequests').mockResolvedValue([...orgRows, { ...orgRows[0], id: 'CR-4' }]);
		const fixture = await render(users.approver);
		const host: HTMLElement = fixture.nativeElement;
		const filter = host.querySelector('select');
		const selectStatus = (status: string) => {
			filter.value = status;
			filter.dispatchEvent(new Event('change'));
			fixture.detectChanges();
		};
		const renderedIds = () => Array.from(host.querySelectorAll('tbody td:first-child'), (cell) => cell.textContent.trim());

		selectStatus('PENDING_APPROVAL');
		expect(fixture.componentInstance.visibleRows.map((row) => row.id)).toEqual(['CR-1', 'CR-4']);
		expect(renderedIds()).toEqual(['CR-1', 'CR-4']);

		selectStatus('REJECTED');
		expect(fixture.componentInstance.visibleRows).toEqual([]);
		expect(host.querySelector('.cr-list__filtered-empty').textContent).toContain('No change requests match');
		expect(host.querySelector('.cr-list__empty')).toBeNull();
		expect(host.querySelector('table')).toBeNull();

		selectStatus('ALL');
		expect(renderedIds()).toEqual(['CR-1', 'CR-2', 'CR-3', 'CR-4']);
		expect(host.querySelector('.cr-list__filtered-empty')).toBeNull();
	});

	it('shows loading, reports a network error, and reloads the table on Retry', async () => {
		TestBed.inject(CrApiService).failNext = true;
		const fixture = TestBed.createComponent(CrListComponent);
		const host: HTMLElement = fixture.nativeElement;

		fixture.detectChanges();
		expect(host.querySelector('.cr-list__loading')).not.toBeNull();
		expect(host.querySelector('table')).toBeNull();

		await fixture.whenStable();
		fixture.detectChanges();
		expect(host.querySelector('[role="alert"]').textContent).toContain('Network error');
		expect(host.querySelector('.cr-list__loading')).toBeNull();

		host.querySelector('button').click();
		fixture.detectChanges();
		expect(host.querySelector('.cr-list__loading')).not.toBeNull();
		expect(host.querySelector('[role="alert"]')).toBeNull();

		await fixture.whenStable();
		fixture.detectChanges();
		expect(host.querySelectorAll('tbody tr')).toHaveLength(3);
		expect(host.querySelector('.cr-list__loading')).toBeNull();
	});

	it('keeps the updated list if an older read returns after a review', async () => {
		const fixture = await render(users.approver);
		const component = fixture.componentInstance;
		const oldRows = component.visibleRows;
		const api = TestBed.inject(CrApiService);
		let finishOldRead: (rows: CrSummary[]) => void;
		const delayed = new Promise<CrSummary[]>((resolve) => {
			finishOldRead = resolve;
		});
		jest.spyOn(api, 'listChangeRequests').mockReturnValueOnce(delayed);
		const oldLoad = component.load();
		await api.approve(users.approver, 'CR-1', '2026-03-03T10:00:00.000Z');
		await component.load();
		finishOldRead(oldRows);
		await oldLoad;
		fixture.detectChanges();
		expect(fixture.nativeElement.querySelector('.cr-list__row .cr-status').textContent).toBe('Approved');
	});
});
