import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { CrApiService } from '../../api/cr-api.service';
import { details, users } from '../../api/fixtures';
import { AppComponent } from '../../app/app.component';
import { CrDetailComponent } from './cr-detail.component';
import { CrListComponent } from '../cr-list/cr-list.component';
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

async function renderApp(): Promise<ComponentFixture<AppComponent>> {
	const fixture = TestBed.createComponent(AppComponent);
	fixture.detectChanges();
	await fixture.whenStable();
	fixture.detectChanges();
	return fixture;
}

async function switchUser(fixture: ComponentFixture<AppComponent>, key: string): Promise<void> {
	const switcher: HTMLSelectElement = fixture.nativeElement.querySelector('.app-header select');
	switcher.value = key;
	switcher.dispatchEvent(new Event('change'));
	fixture.detectChanges();
	await fixture.whenStable(); // The shell recreates both panes on the next turn.
	fixture.detectChanges();
	await fixture.whenStable(); // The new panes load the selected user's data.
	fixture.detectChanges();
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
		const cr = details['CR-1'];
		const [sent, submitted, created] = cr.audit;
		jest.spyOn(TestBed.inject(CrApiService), 'getChangeRequest').mockResolvedValue({ ...cr, audit: [submitted, sent, created] });
		const fixture = await render(users.approver, 'CR-1');
		const host: HTMLElement = fixture.nativeElement;
		expect(Array.from(host.querySelectorAll('.cr-timeline__action'), (entry) => entry.textContent.trim())).toEqual([
			'Create',
			'Submit',
			'Send for approval',
		]);
		const firstTime = host.querySelector('time');
		expect(firstTime.dateTime).toBe('2026-03-02T09:00:00.000Z');
		expect(firstTime.textContent).toContain('09:00 UTC');
		expect(fixture.componentInstance.detail.audit.map((entry) => entry.action)).toEqual(['SUBMIT', 'SEND_FOR_APPROVAL', 'CREATE']);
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
		const fixture = await renderApp();
		const host: HTMLElement = fixture.nativeElement;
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
		const secondRequest = rows[1].querySelector('button');
		expect(secondRequest.getAttribute('aria-label')).toContain('CR-2');
		secondRequest.click();
		fixture.detectChanges();
		expect(secondRequest.getAttribute('aria-current')).toBe('true');
		expect(rows[0].querySelector('button').hasAttribute('aria-current')).toBe(false);
		expect(document.activeElement).toBe(host.querySelector('.review-panel'));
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
		expect(host.querySelector('.cr-detail .cr-status').textContent).toBe('Draft');
		expect(host.querySelector<HTMLButtonElement>('.cr-actions__approve').disabled).toBe(true);

		rows[0].click(); // CR-1
		fixture.detectChanges();
		await fixture.whenStable();
		fixture.detectChanges();
		expect(host.querySelector('textarea').value).toBe('');
	});

	it.each([
		{ scenario: 'a read-only viewer', user: users.viewer, id: 'CR-1' },
		{ scenario: 'an applied request', user: users.approver, id: 'CR-2' },
		{ scenario: 'a different organization', user: users.otherOrg, id: 'CR-1' },
	])('guards both action handlers for $scenario', async ({ user, id }) => {
		const fixture = await render(user, id);
		const api = TestBed.inject(CrApiService);
		const approve = jest.spyOn(api, 'approve');
		const reject = jest.spyOn(api, 'reject');
		fixture.componentInstance.rejectControl.setValue('Needs revision');
		await fixture.componentInstance.approve();
		await fixture.componentInstance.reject();
		expect(approve).not.toHaveBeenCalled();
		expect(reject).not.toHaveBeenCalled();
	});

	it.each([
		{ policy: 'cr_a_u', mayReview: true },
		{ policy: 'cr_a_w', mayReview: true },
		{ policy: 'cr_x_o', mayReview: false },
	])('uses the action in policy $policy to gate a pending review', async ({ policy, mayReview }) => {
		const fixture = await render({ ...users.viewer, id: 'alice', policies: ['cr_r_o', policy] }, 'CR-1');
		const host: HTMLElement = fixture.nativeElement;
		expect(host.querySelector<HTMLButtonElement>('.cr-actions__approve').disabled).toBe(!mayReview);
		expect(host.querySelector('.cr-actions__reject') !== null).toBe(mayReview);
	});

	it.each(['SUBMITTED', 'CANCELLED'] as const)('disables review for an approver on a %s request', async (status) => {
		jest.spyOn(TestBed.inject(CrApiService), 'getChangeRequest').mockResolvedValue({ ...details['CR-1'], status });
		const fixture = await render(users.approver, 'CR-1');
		const host: HTMLElement = fixture.nativeElement;
		expect(host.querySelector<HTMLButtonElement>('.cr-actions__approve').disabled).toBe(true);
		expect(host.querySelector('.cr-actions__reject')).toBeNull();
	});

	it('requires a nonblank reason and records the trimmed reason in the rejection timeline', async () => {
		const fixture = await render(users.approver, 'CR-1');
		const host: HTMLElement = fixture.nativeElement;
		const reject = jest.spyOn(TestBed.inject(CrApiService), 'reject');
		const button = host.querySelector<HTMLButtonElement>('.cr-actions__reject-btn');
		const input = host.querySelector('textarea');
		expect(button.disabled).toBe(true);
		input.value = '  \n ';
		input.dispatchEvent(new Event('input'));
		input.dispatchEvent(new Event('blur'));
		await fixture.componentInstance.reject();
		fixture.detectChanges();
		expect(button.disabled).toBe(true);
		const reasonError = host.querySelector('.cr-actions__reason-error');
		expect(reasonError.textContent).toContain('Please enter a reason');
		expect(input.getAttribute('aria-describedby')).toBe(reasonError.id);
		expect(input.getAttribute('aria-invalid')).toBe('true');
		expect(reject).not.toHaveBeenCalled();

		input.value = '  Check the quantity.  ';
		input.dispatchEvent(new Event('input'));
		fixture.detectChanges();
		expect(button.disabled).toBe(false);
		expect(input.hasAttribute('aria-describedby')).toBe(false);
		expect(input.hasAttribute('aria-invalid')).toBe(false);
		const submit = jest.spyOn(fixture.componentInstance, 'reject');
		button.click();
		await submit.mock.results[0].value;
		fixture.detectChanges();
		expect(reject).toHaveBeenCalledWith(users.approver, 'CR-1', expect.any(String), 'Check the quantity.');
		expect(host.querySelector('.cr-status').textContent).toBe('Rejected');
		expect(host.querySelector('.cr-timeline__note').textContent).toBe('Check the quantity.');
		expect(host.querySelector('.cr-actions__reject')).toBeNull();
	});

	it.each(['approve', 'reject'] as const)('allows only one decision during a slow %s call', async (action) => {
		const fixture = await render(users.approver, 'CR-1');
		const component = fixture.componentInstance;
		const host: HTMLElement = fixture.nativeElement;
		const api = TestBed.inject(CrApiService);
		api.latencyMs = 5;
		const approve = jest.spyOn(api, 'approve');
		const reject = jest.spyOn(api, 'reject');
		component.rejectControl.setValue('Needs revision');
		const first = component[action]();
		fixture.detectChanges();
		expect(host.querySelector<HTMLButtonElement>('.cr-actions__approve').disabled).toBe(true);
		expect(host.querySelector<HTMLButtonElement>('.cr-actions__reject-btn').disabled).toBe(true);
		expect(host.querySelector('textarea').readOnly).toBe(true);
		expect(host.querySelector('.cr-actions [role="status"]')).not.toBeNull();
		await Promise.all([component.approve(), component.reject(), first]);
		await component[action]();
		fixture.detectChanges();
		expect(approve).toHaveBeenCalledTimes(action === 'approve' ? 1 : 0);
		expect(reject).toHaveBeenCalledTimes(action === 'reject' ? 1 : 0);
		const decision = component.detail.audit.filter((entry) => entry.action === action.toUpperCase());
		expect(decision).toHaveLength(1);
		expect(decision[0].byUserId).toBe(users.approver.id);
		expect(host.querySelector('.cr-status').textContent).toBe(action === 'approve' ? 'Approved' : 'Rejected');
		expect(host.querySelector('.cr-actions [role="status"]')).toBeNull();
	});

	it.each([
		{ response: 'successful', failNext: false },
		{ response: 'lost', failNext: true },
	])('shows the saved decision in the detail and filtered list after a $response approval response', async ({ failNext }) => {
		const fixture = await renderApp();
		const host: HTMLElement = fixture.nativeElement;
		const filter = host.querySelector<HTMLSelectElement>('.cr-list__filter');
		filter.value = 'PENDING_APPROVAL';
		filter.dispatchEvent(new Event('change'));
		fixture.detectChanges();
		expect(host.querySelectorAll('.cr-list__row')).toHaveLength(1);

		const detail: CrDetailComponent = fixture.debugElement.query(By.directive(CrDetailComponent)).componentInstance;
		const list: CrListComponent = fixture.debugElement.query(By.directive(CrListComponent)).componentInstance;
		const refresh = jest.spyOn(list, 'load');
		const submit = jest.spyOn(detail, 'approve');
		TestBed.inject(CrApiService).failNext = failNext;
		host.querySelector<HTMLButtonElement>('.cr-actions__approve').click();
		await submit.mock.results[0].value;
		await refresh.mock.results[0].value;
		fixture.detectChanges();
		const error = host.querySelector('.cr-actions__error');
		if (failNext) expect(error.textContent).toContain('Network error');
		else expect(error).toBeNull();
		expect(host.querySelector('.cr-detail .cr-status').textContent).toBe('Approved');
		expect(host.querySelector<HTMLButtonElement>('.cr-actions__approve').disabled).toBe(true);
		expect(detail.detail.audit.filter((entry) => entry.action === 'APPROVE')).toHaveLength(1);
		expect(filter.value).toBe('PENDING_APPROVAL');
		expect(host.querySelector('.cr-list__filtered-empty')).not.toBeNull();
		filter.value = 'APPROVED';
		filter.dispatchEvent(new Event('change'));
		fixture.detectChanges();
		expect(host.querySelector('.cr-list__row').textContent).toContain('CR-1');
	});

	it('keeps the reason and allows a retry when a failed rejection left the request pending', async () => {
		const fixture = await render(users.approver, 'CR-1');
		const component = fixture.componentInstance;
		const host: HTMLElement = fixture.nativeElement;
		const reject = jest.spyOn(TestBed.inject(CrApiService), 'reject').mockImplementationOnce(async () => {
			throw new Error('Request unavailable');
		});
		component.rejectControl.setValue('Incorrect quantity');
		await component.reject();
		fixture.detectChanges();
		expect(host.querySelector('.cr-actions__error').textContent).toContain('Request unavailable');
		expect(host.querySelector('textarea').value).toBe('Incorrect quantity');
		expect(host.querySelector<HTMLButtonElement>('.cr-actions__reject-btn').disabled).toBe(false);
		await component.reject();
		fixture.detectChanges();
		expect(host.querySelector('.cr-status').textContent).toBe('Rejected');
		expect(host.querySelector('.cr-actions__error')).toBeNull();
		expect(reject).toHaveBeenCalledTimes(2);
	});

	it('offers a read retry if the action response and the status refresh both fail', async () => {
		const fixture = await render(users.approver, 'CR-1');
		const component = fixture.componentInstance;
		const host: HTMLElement = fixture.nativeElement;
		const api = TestBed.inject(CrApiService);
		const approve = jest.spyOn(api, 'approve');
		api.failNext = true;
		jest.spyOn(api, 'getChangeRequest').mockImplementationOnce(async () => {
			throw new Error('Status unavailable');
		});
		await component.approve();
		fixture.detectChanges();
		expect(host.querySelector('.cr-actions__error').textContent).toContain('Network error');
		expect(host.querySelector('.cr-detail__error').textContent).toContain('Status unavailable');
		expect(host.querySelector('.cr-actions__approve')).toBeNull();
		const reload = jest.spyOn(component, 'load');
		host.querySelector<HTMLButtonElement>('.cr-detail__error button').click();
		await reload.mock.results[0].value;
		fixture.detectChanges();
		expect(host.querySelector('.cr-status').textContent).toBe('Approved');
		expect(approve).toHaveBeenCalledTimes(1);
	});

	it('keeps a late action error off the newly selected request', async () => {
		const fixture = await render(users.approver, 'CR-1');
		const component = fixture.componentInstance;
		const api = TestBed.inject(CrApiService);
		let failApproval: (error: Error) => void;
		const pending = new Promise<CrDetail>((_, reject) => {
			failApproval = reject;
		});
		jest.spyOn(api, 'approve').mockReturnValueOnce(pending);
		const read = jest.spyOn(api, 'getChangeRequest');
		const submitting = component.approve();
		fixture.ngZone.run(() => fixture.componentRef.setInput('id', 'CR-2'));
		await fixture.whenStable();
		failApproval(new Error('Old response'));
		await submitting;
		fixture.detectChanges();
		expect(component.detail.id).toBe('CR-2');
		expect(fixture.nativeElement.querySelector('.cr-actions__error')).toBeNull();
		expect(read.mock.calls.map(([, id]) => id)).toEqual(['CR-2']);
	});

	it('keeps the new organization and selection when the previous user receives an approval response', async () => {
		const fixture = await renderApp();
		const host: HTMLElement = fixture.nativeElement;
		const api = TestBed.inject(CrApiService);
		const approve = api.approve.bind(api);
		let acknowledge: () => void;
		const response = new Promise<void>((resolve) => {
			acknowledge = resolve;
		});
		jest.spyOn(api, 'approve').mockImplementationOnce(async (user, id, at) => {
			const saved = await approve(user, id, at);
			await response;
			return saved;
		});
		const previousDetail: CrDetailComponent = fixture.debugElement.query(By.directive(CrDetailComponent)).componentInstance;
		const submitting = previousDetail.approve();
		await switchUser(fixture, 'otherOrg');
		expect(host.querySelector('app-cr-detail')).toBeNull();
		host.querySelector<HTMLTableRowElement>('.cr-list__row').click();
		fixture.detectChanges();
		await fixture.whenStable();
		acknowledge();
		await submitting;
		fixture.detectChanges();
		expect(host.querySelector('.cr-detail h2').textContent).toBe(details['CR-9'].title);
		expect(host.querySelector('.cr-detail .cr-status').textContent).toBe('Pending approval');
		expect(host.querySelector('.cr-list__row').textContent).toContain('CR-9');
		expect(host.querySelector('.cr-actions__error')).toBeNull();
	});

	it('keeps the pending request readable when switching to the viewer in the same organization', async () => {
		const fixture = await renderApp();
		const host: HTMLElement = fixture.nativeElement;
		expect(host.querySelector<HTMLButtonElement>('.cr-actions__approve').disabled).toBe(false);
		await switchUser(fixture, 'viewer');
		expect(host.querySelector('.cr-detail h2').textContent).toBe(details['CR-1'].title);
		expect(host.querySelector<HTMLButtonElement>('.cr-actions__approve').disabled).toBe(true);
		expect(host.querySelector('.cr-actions__reject')).toBeNull();
	});
});
