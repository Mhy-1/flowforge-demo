# FlowForge

I built a browser-based workflow editor with an Arabic interface. Connect steps on a React Flow canvas, configure each node and inspect the simulated run log.

[Open the four-step demo](https://flowforge-demo.vercel.app/editor/flow-welcome-email) · [Read the simulator](src/lib/mock-executor.ts) · [See the example graph](src/data/mock-flows.ts)

[![The Arabic editor shows a webhook, a JSON transformation, a welcome email and a log step.](editor.png)](https://flowforge-demo.vercel.app/editor/flow-welcome-email)

## What to try

1. Open the welcome email workflow. Follow the connections from the webhook to the log.
2. Inspect a node and start a simulated run. The simulator can deliberately fail a step. When that happens, the log records the failure and the run stops.
3. Export a workflow as JSON. Changes saved in the app stay in that browser’s local storage.

The email step is simulated. This demo sends no email and needs no database or background worker.

## Features

- **Visual Flow Editor**: Drag-and-drop interface built with React Flow
- **Custom Node Types**: Trigger, Action, Logic, Transform, and Output nodes
- **Node Configuration**: Right sidebar for editing node properties
- **Mock Execution**: Simulated flow execution with real-time logs
- **Import/Export**: Save and load flows as JSON files
- **localStorage Persistence**: All data saved in browser storage

## Quick Start

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build
```

Then open [http://localhost:3000](http://localhost:3000) in your browser.

## Tech Stack

- **Next.js 14** - React framework with App Router
- **React Flow** - Visual flow editor
- **TypeScript** - Type safety
- **Tailwind CSS** - Styling
- **localStorage** - Data persistence

## Project Structure

```
flowforge-demo/
├── src/
│   ├── app/                    # Next.js pages
│   │   ├── page.tsx           # Dashboard
│   │   ├── editor/[id]/       # Flow editor
│   │   ├── layout.tsx         # Root layout
│   │   └── globals.css        # Global styles
│   ├── components/
│   │   ├── flow-editor/       # Editor components
│   │   │   ├── FlowCanvas.tsx
│   │   │   ├── FlowToolbar.tsx
│   │   │   ├── NodePalette.tsx
│   │   │   ├── NodeConfigPanel.tsx
│   │   │   ├── ExecutionPanel.tsx
│   │   │   ├── custom-nodes/  # Node components
│   │   │   └── types.ts
│   │   ├── DemoBadge.tsx
│   │   └── ImportFlowDialog.tsx
│   ├── data/
│   │   ├── mock-flows.ts      # Sample flows
│   │   ├── mock-runs.ts       # Sample execution history
│   │   └── node-definitions.ts
│   ├── lib/
│   │   ├── mock-db.ts         # localStorage CRUD
│   │   ├── mock-executor.ts   # Execution simulation
│   │   └── utils.ts
│   └── types/
│       └── index.ts           # TypeScript definitions
├── package.json
├── tsconfig.json
├── tailwind.config.js
└── next.config.js
```

## Available Nodes

### Triggers
- **Manual Trigger** - Start workflow manually
- **Webhook Trigger** - Receive HTTP webhooks
- **Schedule Trigger** - Run on schedule

### Actions
- **HTTP Request** - Make API calls
- **Send Email** - Send emails via SMTP
- **Slack Message** - Send Slack notifications

### Logic
- **If/Else** - Conditional branching
- **Switch** - Multi-way branching
- **Loop** - Iterate over data

### Transform
- **Set Variable** - Set data values
- **JSON Transform** - Transform JSON data
- **Code** - Custom JavaScript

### Output
- **Debug Log** - Log execution data

## Demo Mode

This is a demonstration version with the following characteristics:

- **No Backend Required**: Everything runs client-side
- **localStorage Persistence**: Data persists until browser storage is cleared
- **Mock Execution**: Flow execution is simulated with realistic timing
- **Sample Data**: Pre-loaded with example workflows

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Cmd/Ctrl + S` | Save flow |
| `Delete/Backspace` | Delete selected node |
| `Escape` | Deselect all |

## License

MIT
