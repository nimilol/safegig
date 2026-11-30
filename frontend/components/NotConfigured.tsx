export function NotConfigured() {
  return (
    <div className="card border-vermillion/40 p-6">
      <p className="font-display text-lg">SafeGig contract not configured</p>
      <p className="mt-1 text-sm text-muted">
        Set <code className="font-mono">NEXT_PUBLIC_ESCROW_ADDRESS</code>, <code className="font-mono">NEXT_PUBLIC_TOKEN_ADDRESS</code> and{" "}
        <code className="font-mono">NEXT_PUBLIC_DEPLOY_BLOCK</code> from <code className="font-mono">deployments/&lt;chainId&gt;.json</code>.
        No gigs are shown until the app reads a real deployed contract.
      </p>
    </div>
  );
}
