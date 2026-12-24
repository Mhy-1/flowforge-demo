# FlowForge

What happens when the carrier fails **after** inventory is reserved? I built FlowForge to make that decision visible. Run a fictional order, trace its data through each step, and retry shipping without reserving the same stock twice.

[Open FlowForge](https://flowforge-demo.vercel.app/) · [Read the engine](src/lib/fulfillment/engine.ts) · [Inspect the tests](tests)

![An order runs through stock check and reservation. Tape is laid from step to step, tears when the carrier fails, and continues from the tear when shipping is retried. The parcel closes, waits without a label, then ships.](demo.webp)

## Try the failure path

1. Choose **Carrier outage** and select **Run order**. The simulation reserves 3 of 12 units, leaves 9 available and stops before creating a shipment. The tape tears, and the parcel stays closed without a label.
2. Select **Retry shipping**. Only the shipping step repeats: the tape goes on from the tear, and what was already laid is not laid again. The simulation creates one shipment and prepares an email receipt preview.
3. **Run log** draws both attempts on one simulated time scale. Select the failed attempt and the successful retry to compare their inputs, outputs and inventory. Both belong to the same run.
4. Choose **Low stock** and run again. The order goes on hold. Nothing is reserved or shipped.

## Two ways to explore

The **studio** opens in English and supports Arabic, mirrored from right to left. Its six-step graph is fixed so you can compare outcomes by changing one input. The order desk tracks twelve fictional US orders. Eleven have sample results. Run history keeps the latest forty outcomes and resets on reload. Displayed durations are simulated, independent of playback speed.

The **builder** opens an Arabic workspace for making your own graphs with React Flow. Connect steps, choose an IF branch, simulate failure at a specific node and export or import JSON. Workflows and the latest fifty results stay in browser storage when available. If storage is blocked, the builder warns you and uses temporary memory.

Both workspaces run in the browser. No messages or shipments are sent, no third-party APIs are called, and user-supplied code and expressions are never evaluated. Use fictional data only.

The outage is scripted: the first shipping attempt fails and the retry succeeds. A live system would also need durable state, an idempotency key on the carrier request, and reconciliation when a timeout leaves the outcome unknown.

## Engineering decisions

| Design question | Implementation |
| --- | --- |
| How can a retry keep the reservation? | The [order engine](src/lib/fulfillment/engine.ts) retries the shipping transition on the existing state. The [session reducer](src/lib/fulfillment/session.ts) updates the original run. |
| What did the system know at the time? | [The run log](src/components/studio/Bench.tsx) reconstructs an event from the recorded steps. It distinguishes projected data from recorded output. |
| Can the picture claim more than the engine did? | [The parcel](src/components/studio/Parcel.tsx) is drawn from the order record alone, so it has no label until a shipment exists. Three.js loads after the page. Still pictures show first, and stay where graphics are drawn in software. |
| How do branches rejoin? | The [library planner](src/lib/plan-workflow.ts) waits for incoming decisions, visits a shared destination once and rejects cycles. |
| What protects a draft? | [File validation](src/lib/workflow-file.ts) checks graph structure. The [storage adapter](src/lib/mock-db.ts) checks the last saved version before updating, and export never writes to storage. |

## Run locally

Use Node.js 22 or newer and npm. No credentials, database or queue are required.

```sh
npm ci
npm run dev
```

Open [the studio](http://localhost:3000/), [the Arabic view](http://localhost:3000/?lang=ar) or [the builder](http://localhost:3000/library).

## Verify

```sh
npm run check
npx playwright install chromium
npm run test:e2e
```

The check command runs ESLint, TypeScript, Node tests and a production build. The Playwright suite starts the built app on a separate local port and uses isolated browser contexts. Run `npm start` to inspect the production build yourself. [GitHub Actions](.github/workflows/ci.yml) runs the same checks on pull requests and on `main`.

Built with Next.js, React, TypeScript, Three.js, React Flow and Lucide. The typefaces are Geist, Geist Mono, Alexandria and IBM Plex Sans Arabic. Their licenses are in [src/app/fonts](src/app/fonts).

## License

MIT
