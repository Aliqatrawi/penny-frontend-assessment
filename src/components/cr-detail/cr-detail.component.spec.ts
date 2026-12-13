import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CrApiService } from '../../api/cr-api.service';
import { details, users } from '../../api/fixtures';
import { AppComponent } from '../../app/app.component';
import { CrDetailComponent } from './cr-detail.component';
import { SessionService } from '../../session/session.service';
import { CrDetail, ReqUser } from '../../models/cr.models';

async function render(user: ReqUser, id: string): Promise<ComponentFixture<CrDetailComponent>> {
	TestBed.inject(SessionService).user = user;
	const fixture = TestBed.createComponent(CrDetailComponent);
	fixture.ngZone.run(() => fixture.componentRef.setInput('id', id));
	fixture.detectChanges();
	await fixture.whenStable();
	fixture.detectChanges();
	return fixture;
}

describe('CrDetailComponent', () => {
	beforeEach(async () => {
		await TestBed.configureTestingModule({ imports: [CrDetailComponent, AppComponent] }).compileComponents();
	});

	it('loads and renders the change request title', async () => {
		const fixture = await render(users.approver, 'CR-1');
		expect(fixture.nativeElement.querySelector('.cr-detail__header h2').textContent).toContain('Add 1 unit of SKU-A');
	});

	it('disables Approve for a read-only viewer on a pending CR', async () => {
		const fixture = await render(users.viewer, 'CR-1'); // viewer: cr_r_o only; CR-1 is PENDING_APPROVAL
		const approveBtn: HTMLButtonElement = fixture.nativeElement.querySelector('.cr-actions__approve');
		expect(approveBtn.disabled).toBe(true);
		expect(fixture.nativeElement.querySelector('.cr-actions__reject')).toBeNull();
	});

	it('renders all four diff types, before and after values, and a negative delta', async () => {
		const cr = details['CR-1'];
		const sample: CrDetail = {
			...cr,
			baselineLineItems: [...cr.baselineLineItems, { sku: 'OLD', description: 'Old part', quantity: 1, unitPrice: 1000 }],
			proposedLineItems: [...cr.proposedLineItems, { sku: 'NEW', description: 'New part', quantity: 2, unitPrice: 24.75 }],
			baselineTotal: 9000,
			newTotal: 8549.5,
			delta: -450.5,
		};
		jest.spyOn(TestBed.inject(CrApiService), 'getChangeRequest').mockResolvedValue(sample);
		const fixture = await render(users.approver, cr.id);
		const host: HTMLElement = fixture.nativeElement;
		const rows = Array.from(host.querySelectorAll<HTMLTableRowElement>('.cr-diff__row'), (row) =>
			Array.from(row.cells, (cell) => cell.textContent.trim()),
		);
		expect(rows).toEqual([
			['SKU-A', 'changed', 'Widget A · 10 × USD 500.00', 'Widget A · 11 × USD 500.00'],
			['SKU-B', 'unchanged', 'Widget B · 30 × USD 100.00', 'Widget B · 30 × USD 100.00'],
			['OLD', 'removed', 'Old part · 1 × USD 1,000.00', '—'],
			['NEW', 'added', '—', 'New part · 2 × USD 24.75'],
		]);
		expect(Array.from(host.querySelectorAll('.cr-detail__totals dd'), (value) => value.textContent.trim())).toEqual([
			'USD 9,000.00',
			'USD 8,549.50',
			'USD -450.50',
		]);
	});

	it('explains when a request has no line items or approval history', async () => {
		jest.spyOn(TestBed.inject(CrApiService), 'getChangeRequest').mockResolvedValue({
			...details['CR-3'],
			baselineLineItems: [],
			proposedLineItems: [],
			baselineTotal: 0,
			newTotal: 0,
			audit: [],
		});
		const fixture = await render(users.approver, 'CR-3');
		const host: HTMLElement = fixture.nativeElement;
		expect(host.querySelector('.cr-diff').textContent).toContain('No line items to compare.');
		expect(host.querySelector('.cr-timeline').textContent).toContain('No approval history yet.');
	});

	it('shows the oldest audit entry first and preserves the API order', async () => {
		const fixture = await render(users.approver, 'CR-1');
		const host: HTMLElement = fixture.nativeElement;
		expect(Array.from(host.querySelectorAll('.cr-timeline__action'), (entry) => entry.textContent.trim())).toEqual([
			'CREATE',
			'SUBMIT',
			'SEND_FOR_APPROVAL',
		]);
		expect(fixture.componentInstance.detail.audit.map((entry) => entry.action)).toEqual(['SEND_FOR_APPROVAL', 'SUBMIT', 'CREATE']);
	});

	it('shows a description-only change and disables actions on an applied request', async () => {
		const fixture = await render(users.approver, 'CR-2');
		const host: HTMLElement = fixture.nativeElement;
		const cells = host.querySelectorAll('.cr-diff__row td');
		expect(cells[1].textContent.trim()).toBe('changed');
		expect(cells[2].textContent.trim()).toBe('Widget B · 30 × USD 100.00');
		expect(cells[3].textContent.trim()).toBe('Widget B (new supplier) · 30 × USD 100.00');
		expect(host.querySelector('.cr-detail__delta').textContent.trim()).toBe('USD 0.00');
		expect(host.querySelector<HTMLButtonElement>('.cr-actions__approve').disabled).toBe(true);
		expect(host.querySelector('.cr-actions__reject')).toBeNull();
	});

	it('keeps the latest list selection when an earlier detail response arrives late', async () => {
		const fixture = TestBed.createComponent(AppComponent);
		const host: HTMLElement = fixture.nativeElement;
		fixture.detectChanges();
		await fixture.whenStable();
		fixture.detectChanges();
		expect(host.querySelector<HTMLButtonElement>('.cr-actions__approve').disabled).toBe(false);
		const reason = host.querySelector('textarea');
		reason.value = 'Comment for CR-1';
		reason.dispatchEvent(new Event('input'));

		let finishRead: (detail: CrDetail) => void;
		const slowRead = new Promise<CrDetail>((resolve) => {
			finishRead = resolve;
		});
		jest.spyOn(TestBed.inject(CrApiService), 'getChangeRequest').mockReturnValueOnce(slowRead);
		const rows = host.querySelectorAll<HTMLTableRowElement>('.cr-list__row');
		rows[1].click(); // CR-2
		fixture.detectChanges();
		expect(host.querySelector('.cr-detail__loading')).not.toBeNull();
		expect(host.querySelector('.cr-detail__header')).toBeNull();

		rows[2].click(); // CR-3
		fixture.detectChanges();
		await fixture.whenStable();
		fixture.detectChanges();
		expect(host.querySelector('.cr-detail h2').textContent).toBe(details['CR-3'].title);
		finishRead(details['CR-2']);
		await slowRead;
		fixture.detectChanges();
		expect(host.querySelector('.cr-detail h2').textContent).toBe(details['CR-3'].title);
		expect(host.querySelector('.cr-detail .cr-status').textContent).toBe('DRAFT');
		expect(host.querySelector<HTMLButtonElement>('.cr-actions__approve').disabled).toBe(true);

		rows[0].click(); // CR-1
		fixture.detectChanges();
		await fixture.whenStable();
		fixture.detectChanges();
		expect(host.querySelector('textarea').value).toBe('');
	});
});
