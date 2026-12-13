# Change Request Review UI

An Angular 15 application for reviewing changes to purchase agreements. Users can view and filter change requests, compare original and proposed line items, inspect approval history, and approve or reject requests based on their permissions.

The application uses a mock API instead of a real backend.

## Requirements

- Node.js 18.20.3
- npm

## Installation and Setup

Clone the repository and run the following commands from the project root:

```bash
npm ci
npm start
```

Open the application at:

http://localhost:4200

Use the **Acting as** dropdown to switch between the approver, viewer, and reviewer from another organization.

Press `Ctrl+C` to stop the development server.

## Features

- Change request list with status filtering.
- Loading, empty, and error states.
- Comparison of original and proposed line items.
- Detection of quantity, unit price, and description changes.
- Financial totals and delta.
- Chronological approval history.
- Role-based permissions and organization-level access.
- Approval and rejection with input validation.
- Duplicate submission prevention.
- API error handling and recovery.
- Responsive layout and keyboard accessibility.

## Project Structure

```text
src/
├── api/
│   ├── cr-api.service.ts
│   └── fixtures.ts
├── app/
│   ├── app.component.ts
│   └── app.component.html
├── common/
│   ├── view-state.ts
│   ├── permissions.ts
│   ├── money.util.ts
│   └── review-label.pipe.ts
├── components/
│   ├── cr-list/
│   ├── cr-detail/
│   ├── diff.util.ts
│   └── diff.spec.ts
├── models/
│   └── cr.models.ts
├── session/
│   └── session.service.ts
├── index.html
├── main.ts
├── polyfills.ts
└── styles.css
```

## Application Architecture

- **AppComponent:** Manages request selection and user switching.
- **CrListComponent:** Fetches change requests and filters them by status.
- **CrDetailComponent:** Displays request details, compares line items, checks permissions, and handles approval and rejection.
- **CrApiService:** Simulates API requests, responses, delays, and errors.
- **SessionService:** Manages the current user.
- **ViewState:** Represents the current loading, loaded, empty, or error state.

## Permissions

The application uses the existing permission format:

`cr_{action}_{scope}`

Supported actions:

- `r`: Read
- `a`: Approve
- `x`: Apply

Supported scopes:

- `u`: User
- `w`: Workspace
- `o`: Organization

Approval and rejection require a valid approval policy, a matching organization, and a request with the `PENDING_APPROVAL` status.

## Error Handling

The application handles failed API requests by displaying error messages and providing retry options.

If an approval or rejection response fails, the application retrieves the current request status before allowing another submission. This prevents unnecessary duplicate decisions when the mock API has already saved the original decision.

### Simulating an API Error

Start the application using `npm start`, select a change request, and wait for the details to load.

Open the browser developer console and run:

```javascript
const api = ng.getComponent(
    document.querySelector('app-cr-detail')
).api;

Object.assign(api, {
    latencyMs: 1500,
    failNext: true
});
```

Click Approve to observe the loading state, disabled actions, error message, and automatic status recovery.

## Testing and Verification

Run the following commands:

```bash
npm test -- --runInBand
npm run build
npm run typecheck
npm run lint
npx prettier --check "src/**/*.ts"
```

The project uses Jest and Angular TestBed for testing.

Verification results:

- 34 tests passed across 3 test suites.
- Production build passed.
- TypeScript check passed.
- ESLint passed.
- Prettier check passed.

The production build is generated in `dist/cr-review/`.

## Limitations

The application uses an in-memory mock API. Approval and rejection decisions are stored during the current page session. Reloading the page restores the original demo data.

## Documentation

- [Candidate Brief](./CANDIDATE_BRIEF.md)
- [Implementation Notes](./IMPLEMENTATION_NOTES.md)

Implementation notes include technical decisions, assumptions, testing strategy, and AI assistance disclosure.