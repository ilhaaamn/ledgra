export function MoneyHelp() {
  return (
    <details className="rounded-xl border bg-card px-4 py-3 text-sm">
      <summary className="cursor-pointer font-semibold">How do wallets and envelopes work?</summary>
      <div className="mt-3 grid gap-2 leading-relaxed">
        <p><strong>Wallets</strong> hold your money. Each balance tracks what you have in one place, such as a bank account or cash.</p>
        <p><strong>Envelopes</strong> set spending limits by category. Setting a limit leaves your money in your wallets.</p>
        <p><strong>Savings goals</strong> track progress toward a target. Goal tracking isn’t available in Ledgra yet.</p>
        <p className="rounded-lg bg-muted p-3">
          <strong>Illustrative example</strong><br />
          Imagine 800 in the bank and 200 in cash. Together that’s 1,000.
          Set a grocery limit of 200 and the combined wallet balance stays at <strong>1,000</strong>.
        </p>
      </div>
    </details>
  )
}
