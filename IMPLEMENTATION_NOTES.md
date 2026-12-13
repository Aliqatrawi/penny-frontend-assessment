# Implementation Notes

## 1. What I changed

- Fixed the change detection logic to compare quantity, unit price, and description. Corrected the approval permission check to prevent unauthorized users from approving requests.
- Implemented status filtering and added an empty-state message when no requests match the selected status.

- Improved the display of line-item changes, totals, and price differences. Sorted the approval timeline from oldest to newest, fixed permission checks for both actions, and handled request switching to prevent outdated responses from appearing.


## 2. Component & state model

- **CrListComponent:** Fetches change requests from the mock API, displays loading, loaded, empty, and error states, and filters requests by status.
- **CrDetailComponent:** Displays the selected request, line-item changes, totals, and chronological approval history. Controls action availability based on request status and user permissions.
- **ViewState:** Represents the current component state and determines what appears in the interface.
- **Data flow:** Data is fetched from `CrApiService` and displayed using Angular data binding. When the selected request changes, the detail component loads the new request and ignores outdated responses.

## 3. Invariants I keep

| Invariant | How / where |
|---|---|
| Only authorized users can review pending requests. | Permission and status checks in `CrDetailComponent`. |
| Only requests matching the selected status are displayed. | Status filtering in `CrListComponent`. |
| Changes in quantity, unit price, or description are detected correctly. | Comparison logic in `diff.util.ts`. |
| Approval history is displayed in chronological order. | Timeline sorting in `CrDetailComponent`. |
| Outdated responses do not overwrite the current request. | Request version checking in `CrDetailComponent`. |

## 4. Testing strategy

- Used Jest to verify the change detection logic.
- Used Angular TestBed to test rendered components, filtering, permissions, request details, and approval history.
- Tested approval, rejection, validation, and API error handling.
- All 34 tests passed.
- Screen-reader testing was not performed.

## 5. Assumptions

- Each SKU is unique within the baseline and proposed line items.
- The totals and delta provided by the mock API are accurate.
- The existing permission policy defines whether a user can review a request.
- Approval history is displayed from oldest to newest.

## 6. Where I used AI

I used Codex to assist with the following tasks:

- Phase 1: Project orientation and initial analysis.
- Phase 5: Implementing approval, rejection, and error recovery.
- Phase 6: Improving the user interface, responsiveness, and accessibility.
- Writing, improving, and running tests throughout all phases.
- Preparing and refining project documentation.
- Running final verification checks.

## Implementation checklist

- [x] Phase 1. Project orientation and baseline tests.
- [x] Phase 2. Diff and Approve permission fixes.
- [x] Phase 3. List states and status filter.
- [x] Phase 4. Detail preview, timeline, and selection.
- [x] Phase 5. Approve, Reject, and recovery.
- [x] Phase 6. Responsive layout and keyboard access.
- [x] Phase 7. Test coverage and verification.
- [x] Phase 8. Final verification and walkthrough preparation.
