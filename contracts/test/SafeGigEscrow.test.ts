import hre from "hardhat";
import { expect } from "chai";
import chaiAsPromised from "chai-as-promised";
import chai from "chai";
chai.use(chaiAsPromised);
import { loadFixture, time } from "@nomicfoundation/hardhat-network-helpers";
import { keccak256, toHex, parseUnits, getAddress, zeroAddress, type Hex } from "viem";
import { privateKeyToAccount, generatePrivateKey } from "viem/accounts";

const PRICE = parseUnits("100", 6);
const HOUR = 3600n;
const ITEMS = 8;

const verifierAccount = privateKeyToAccount(generatePrivateKey());
const rogueAccount = privateKeyToAccount(generatePrivateKey());

const metadata = JSON.stringify({
  title: "Promo video",
  description: "30s promo",
  checklist: Array.from({ length: ITEMS }, (_, i) => `Item ${i + 1}`),
});
const checklistHash = keccak256(toHex(metadata));
const deliveryHash = keccak256(toHex("https://example.com/delivery"));
const report = JSON.stringify({ items: "test report" });
const itemResultsHash = keccak256(toHex(report));

function popcount(n: number) {
  let c = 0;
  while (n) { c += n & 1; n >>= 1; }
  return c;
}
const score = (mask: number, count = ITEMS) => Math.floor((popcount(mask) * 10000) / count);

async function deploy() {
  const [client, worker, stranger] = await hre.viem.getWalletClients();
  const token = await hre.viem.deployContract("DemoUSD");
  const escrow = await hre.viem.deployContract("SafeGigEscrow", [token.address, verifierAccount.address]);
  const chainId = await (await hre.viem.getPublicClient()).getChainId();
  await token.write.mint([client.account.address, parseUnits("1000", 6)]);
  await token.write.approve([escrow.address, parseUnits("1000", 6)], { account: client.account });
  return { client, worker, stranger, token, escrow, chainId };
}

async function signVerdict(
  escrow: `0x${string}`, chainId: number, gigId: bigint, dHash: Hex,
  scoreBps: number, passMask: number, isFinal: boolean, signer = verifierAccount,
) {
  return signer.signTypedData({
    domain: { name: "SafeGig", version: "1", chainId, verifyingContract: escrow },
    types: {
      Verdict: [
        { name: "gigId", type: "uint256" },
        { name: "deliveryHash", type: "bytes32" },
        { name: "scoreBps", type: "uint16" },
        { name: "passMask", type: "uint8" },
        { name: "itemResultsHash", type: "bytes32" },
        { name: "isFinal", type: "bool" },
      ],
    },
    primaryType: "Verdict",
    message: { gigId, deliveryHash: dHash, scoreBps, passMask, itemResultsHash, isFinal },
  });
}

/** Create -> fund -> accept -> deliver. Returns gigId. */
async function toDelivered(f: Awaited<ReturnType<typeof deploy>>, dHash: Hex = deliveryHash) {
  const { client, worker, escrow } = f;
  const deadline = BigInt(await time.latest()) + 7n * 24n * HOUR;
  await escrow.write.createGig([checklistHash, ITEMS, PRICE, deadline, worker.account.address, metadata], { account: client.account });
  const gigId = await escrow.read.gigCount();
  await escrow.write.fundGig([gigId], { account: client.account });
  await escrow.write.acceptGig([gigId], { account: worker.account });
  await escrow.write.submitDelivery([gigId, dHash, "https://example.com/delivery"], { account: worker.account });
  return gigId;
}

async function toVerified(f: Awaited<ReturnType<typeof deploy>>, mask: number) {
  const gigId = await toDelivered(f);
  const sig = await signVerdict(f.escrow.address, f.chainId, gigId, deliveryHash, score(mask), mask, false);
  await f.escrow.write.submitVerdict([gigId, score(mask), mask, itemResultsHash, sig, report], { account: f.stranger.account });
  return gigId;
}

async function balances(f: Awaited<ReturnType<typeof deploy>>) {
  return {
    client: await f.token.read.balanceOf([f.client.account.address]),
    worker: await f.token.read.balanceOf([f.worker.account.address]),
    escrow: await f.token.read.balanceOf([f.escrow.address]),
  };
}

const State = { Created: 1, Funded: 2, Accepted: 3, Delivered: 4, Verified: 5, Disputed: 6, Paid: 7, PartiallyPaid: 8, Refunded: 9, Cancelled: 10 };

describe("SafeGigEscrow", () => {
  it("locks the full price on fund (worker can see it onchain)", async () => {
    const f = await loadFixture(deploy);
    const deadline = BigInt(await time.latest()) + 24n * HOUR;
    await f.escrow.write.createGig([checklistHash, ITEMS, PRICE, deadline, f.worker.account.address, metadata], { account: f.client.account });
    await f.escrow.write.fundGig([1n], { account: f.client.account });
    expect(await f.token.read.balanceOf([f.escrow.address])).to.equal(PRICE);
    expect((await f.escrow.read.getGig([1n])).state).to.equal(State.Funded);
  });

  it("rejects metadata that does not match the checklist hash, and >8 items", async () => {
    const f = await loadFixture(deploy);
    const deadline = BigInt(await time.latest()) + 24n * HOUR;
    await expect(f.escrow.write.createGig([checklistHash, ITEMS, PRICE, deadline, f.worker.account.address, "tampered"], { account: f.client.account })).to.be.rejectedWith("BadMetadata");
    await expect(f.escrow.write.createGig([checklistHash, 9, PRICE, deadline, f.worker.account.address, metadata], { account: f.client.account })).to.be.rejectedWith("InvalidParams");
  });

  it("happy path: 100% -> worker gets everything", async () => {
    const f = await loadFixture(deploy);
    const before = await balances(f);
    const gigId = await toVerified(f, 0xff);
    await f.escrow.write.approveRelease([gigId], { account: f.client.account });
    const after = await balances(f);
    expect(after.worker - before.worker).to.equal(PRICE);
    expect(after.client - before.client).to.equal(-PRICE);
    expect(after.escrow).to.equal(0n);
    expect((await f.escrow.read.getGig([gigId])).state).to.equal(State.Paid);
  });

  it("incomplete (6 of 8): NO payment, delivery rejected, gig reopened to the named worker", async () => {
    const f = await loadFixture(deploy);
    const before = await balances(f);
    const gigId = await toDelivered(f);
    const sig = await signVerdict(f.escrow.address, f.chainId, gigId, deliveryHash, 7500, 0b00111111, false);
    await f.escrow.write.submitVerdict([gigId, 7500, 0b00111111, itemResultsHash, sig, report]);
    const g = await f.escrow.read.getGig([gigId]);
    expect(g.state).to.equal(State.Accepted); // named worker can redo it
    expect(g.deliveredAt).to.equal(0n);
    expect(g.deliveryURI).to.equal("");
    expect(await f.escrow.read.getReport([gigId])).to.equal(report); // feedback kept onchain
    expect(await f.escrow.read.getRejections([gigId])).to.equal(1n);
    const after = await balances(f);
    expect(after.worker).to.equal(before.worker); // nothing paid
    expect(after.escrow).to.equal(PRICE); // still locked
    // worker redoes the job; complete verdict pays 100%
    const d2 = keccak256(toHex("https://example.com/delivery-v2"));
    await f.escrow.write.submitDelivery([gigId, d2, "https://example.com/delivery-v2"], { account: f.worker.account });
    const sig2 = await signVerdict(f.escrow.address, f.chainId, gigId, d2, 10000, 0xff, false);
    await f.escrow.write.submitVerdict([gigId, 10000, 0xff, itemResultsHash, sig2, report]);
    await f.escrow.write.approveRelease([gigId], { account: f.client.account });
    expect((await balances(f)).worker - before.worker).to.equal(PRICE);
  });

  it("open gig: incomplete delivery reopens the job to the public (anyone can take it)", async () => {
    const f = await loadFixture(deploy);
    const [, , , other] = await hre.viem.getWalletClients();
    const deadline = BigInt(await time.latest()) + 24n * HOUR;
    await f.escrow.write.createGig([checklistHash, ITEMS, PRICE, deadline, zeroAddress, metadata], { account: f.client.account });
    await f.escrow.write.fundGig([1n], { account: f.client.account });
    await f.escrow.write.acceptGig([1n], { account: f.worker.account });
    await f.escrow.write.submitDelivery([1n, deliveryHash, "x"], { account: f.worker.account });
    const sig = await signVerdict(f.escrow.address, f.chainId, 1n, deliveryHash, 0, 0, false);
    await f.escrow.write.submitVerdict([1n, 0, 0, itemResultsHash, sig, report]);
    const g = await f.escrow.read.getGig([1n]);
    expect(g.state).to.equal(State.Funded);
    expect(g.worker).to.equal(zeroAddress);
    await f.escrow.write.acceptGig([1n], { account: other.account }); // someone faster takes it
    expect((await f.escrow.read.getGig([1n])).worker).to.equal(getAddress(other.account.address));
  });
  it("nothing verifiable (0%): no payment, money stays locked; refund only via deadline timeout", async () => {
    const f = await loadFixture(deploy);
    const before = await balances(f);
    const gigId = await toDelivered(f);
    const sig = await signVerdict(f.escrow.address, f.chainId, gigId, deliveryHash, 0, 0, false);
    await f.escrow.write.submitVerdict([gigId, 0, 0, itemResultsHash, sig, report]);
    expect((await balances(f)).escrow).to.equal(PRICE);
    await expect(f.escrow.write.approveRelease([gigId], { account: f.client.account })).to.be.rejectedWith("WrongState");
    const g = await f.escrow.read.getGig([gigId]);
    await time.increaseTo(g.deadline + 48n * HOUR + 1n);
    await f.escrow.write.timeoutRelease([gigId]);
    expect((await balances(f)).client).to.equal(before.client); // full refund after deadline + grace
    expect(before.worker).to.equal((await balances(f)).worker);
  });
  it("release before the 24h dispute window fails", async () => {
    const f = await loadFixture(deploy);
    const gigId = await toVerified(f, 0xff);
    await expect(f.escrow.write.release([gigId])).to.be.rejectedWith("TooEarly");
  });

  it("dispute + final verdict: re-check confirming completion pays 100%", async () => {
    const f = await loadFixture(deploy);
    const before = await balances(f);
    const gigId = await toVerified(f, 0xff);
    await f.escrow.write.dispute([gigId, 6, keccak256(toHex("item 7 is missing"))], { account: f.client.account });
    const g = await f.escrow.read.getGig([gigId]);
    expect(g.state).to.equal(State.Disputed);
    expect(g.disputeMask).to.equal(0b01000000);
    const nonFinal = await signVerdict(f.escrow.address, f.chainId, gigId, deliveryHash, 10000, 0xff, false);
    await expect(f.escrow.write.submitFinalVerdict([gigId, 10000, 0xff, itemResultsHash, nonFinal, report])).to.be.rejectedWith("BadSignature");
    const sig = await signVerdict(f.escrow.address, f.chainId, gigId, deliveryHash, 10000, 0xff, true);
    await f.escrow.write.submitFinalVerdict([gigId, 10000, 0xff, itemResultsHash, sig, report]);
    expect((await balances(f)).worker - before.worker).to.equal(PRICE);
    const g2 = await f.escrow.read.getGig([gigId]);
    expect(g2.finalized).to.equal(true);
    expect(g2.state).to.equal(State.Paid);
    await expect(f.escrow.write.dispute([gigId, 0, keccak256(toHex("again"))], { account: f.client.account })).to.be.rejectedWith("WrongState");
  });

  it("dispute + final verdict: re-check finding an agreed item missing pays nothing and reopens", async () => {
    const f = await loadFixture(deploy);
    const before = await balances(f);
    const gigId = await toVerified(f, 0xff);
    await f.escrow.write.dispute([gigId, 7, keccak256(toHex("item 8 not delivered"))], { account: f.client.account });
    const sig = await signVerdict(f.escrow.address, f.chainId, gigId, deliveryHash, 8750, 0b01111111, true);
    await f.escrow.write.submitFinalVerdict([gigId, 8750, 0b01111111, itemResultsHash, sig, report]);
    const g = await f.escrow.read.getGig([gigId]);
    expect(g.state).to.equal(State.Accepted);
    expect((await balances(f)).worker).to.equal(before.worker);
    expect((await balances(f)).escrow).to.equal(PRICE);
  });
  it("dispute rules: only parties, only within 24h, only real items", async () => {
    const f = await loadFixture(deploy);
    const gigId = await toVerified(f, 0xff);
    const r = keccak256(toHex("reason"));
    await expect(f.escrow.write.dispute([gigId, 0, r], { account: f.stranger.account })).to.be.rejectedWith("NotParty");
    await expect(f.escrow.write.dispute([gigId, 8, r], { account: f.client.account })).to.be.rejectedWith("InvalidParams");
    await time.increase(24n * HOUR);
    await expect(f.escrow.write.dispute([gigId, 0, r], { account: f.client.account })).to.be.rejectedWith("TooLate");
  });

  it("disputed with no final verdict in 48h -> original (complete) verdict stands, full pay", async () => {
    const f = await loadFixture(deploy);
    const before = await balances(f);
    const gigId = await toVerified(f, 0xff);
    await f.escrow.write.dispute([gigId, 7, keccak256(toHex("r"))], { account: f.client.account });
    await expect(f.escrow.write.timeoutRelease([gigId])).to.be.rejectedWith("TooEarly");
    await time.increase(48n * HOUR + 1n);
    await f.escrow.write.timeoutRelease([gigId]);
    expect((await balances(f)).worker - before.worker).to.equal(PRICE);
  });
  it("timeout refund: worker never delivers by deadline + 48h", async () => {
    const f = await loadFixture(deploy);
    const before = await balances(f);
    const deadline = BigInt(await time.latest()) + 24n * HOUR;
    await f.escrow.write.createGig([checklistHash, ITEMS, PRICE, deadline, f.worker.account.address, metadata], { account: f.client.account });
    await f.escrow.write.fundGig([1n], { account: f.client.account });
    await f.escrow.write.acceptGig([1n], { account: f.worker.account });
    await time.increaseTo(deadline + 48n * HOUR - 1n);
    await expect(f.escrow.write.timeoutRelease([1n])).to.be.rejectedWith("TooEarly");
    await time.increase(1n);
    await expect(f.escrow.write.submitDelivery([1n, deliveryHash, "x"], { account: f.worker.account })).to.be.rejectedWith("TooLate");
    await f.escrow.write.timeoutRelease([1n], { account: f.stranger.account });
    const after = await balances(f);
    expect(after.client).to.equal(before.client);
    expect((await f.escrow.read.getGig([1n])).state).to.equal(State.Refunded);
  });

  it("timeout release: client stalls after verdict -> release by score after window + 48h", async () => {
    const f = await loadFixture(deploy);
    const before = await balances(f);
    const gigId = await toVerified(f, 0xff);
    await time.increase(24n * HOUR + 48n * HOUR - 10n);
    await expect(f.escrow.write.timeoutRelease([gigId])).to.be.rejectedWith("TooEarly");
    await time.increase(10n);
    await f.escrow.write.timeoutRelease([gigId], { account: f.stranger.account });
    const after = await balances(f);
    expect(after.worker - before.worker).to.equal(PRICE);
  });

  it("no verdict within 72h of delivery -> refund client", async () => {
    const f = await loadFixture(deploy);
    const before = await balances(f);
    const gigId = await toDelivered(f);
    await time.increase(72n * HOUR - 1n);
    await expect(f.escrow.write.timeoutRelease([gigId])).to.be.rejectedWith("TooEarly");
    await time.increase(1n);
    await f.escrow.write.timeoutRelease([gigId]);
    expect((await balances(f)).client).to.equal(before.client);
  });

  it("cancel before accept refunds; cancel after accept fails", async () => {
    const f = await loadFixture(deploy);
    const before = await balances(f);
    const deadline = BigInt(await time.latest()) + 24n * HOUR;
    await f.escrow.write.createGig([checklistHash, ITEMS, PRICE, deadline, f.worker.account.address, metadata], { account: f.client.account });
    await f.escrow.write.fundGig([1n], { account: f.client.account });
    await expect(f.escrow.write.cancelGig([1n], { account: f.worker.account })).to.be.rejectedWith("NotClient");
    await f.escrow.write.cancelGig([1n], { account: f.client.account });
    expect((await balances(f)).client).to.equal(before.client);
    expect((await f.escrow.read.getGig([1n])).state).to.equal(State.Cancelled);

    await f.escrow.write.createGig([checklistHash, ITEMS, PRICE, deadline, f.worker.account.address, metadata], { account: f.client.account });
    await f.escrow.write.fundGig([2n], { account: f.client.account });
    await f.escrow.write.acceptGig([2n], { account: f.worker.account });
    await expect(f.escrow.write.cancelGig([2n], { account: f.client.account })).to.be.rejectedWith("WrongState");
  });

  it("replayed verdict: a signature for gig A is rejected on gig B", async () => {
    const f = await loadFixture(deploy);
    const gigA = await toDelivered(f);
    const gigB = await toDelivered(f);
    const sigA = await signVerdict(f.escrow.address, f.chainId, gigA, deliveryHash, 10000, 0xff, false);
    await f.escrow.write.submitVerdict([gigA, 10000, 0xff, itemResultsHash, sigA, report]);
    await expect(f.escrow.write.submitVerdict([gigB, 10000, 0xff, itemResultsHash, sigA, report])).to.be.rejectedWith("BadSignature");
    // and cannot be re-submitted on gig A either
    await expect(f.escrow.write.submitVerdict([gigA, 10000, 0xff, itemResultsHash, sigA, report])).to.be.rejectedWith("WrongState");
  });

  it("verdict bound to the delivery hash: signature for a different delivery fails", async () => {
    const f = await loadFixture(deploy);
    const gigId = await toDelivered(f);
    const other = keccak256(toHex("other delivery"));
    const sig = await signVerdict(f.escrow.address, f.chainId, gigId, other, 10000, 0xff, false);
    await expect(f.escrow.write.submitVerdict([gigId, 10000, 0xff, itemResultsHash, sig, report])).to.be.rejectedWith("BadSignature");
  });

  it("only the authorised verifier's signature is accepted", async () => {
    const f = await loadFixture(deploy);
    const gigId = await toDelivered(f);
    const sig = await signVerdict(f.escrow.address, f.chainId, gigId, deliveryHash, 10000, 0xff, false, rogueAccount);
    await expect(f.escrow.write.submitVerdict([gigId, 10000, 0xff, itemResultsHash, sig, report])).to.be.rejectedWith("BadSignature");
  });

  it("score must equal the deterministic rule from the pass bits", async () => {
    const f = await loadFixture(deploy);
    const gigId = await toDelivered(f);
    const sig = await signVerdict(f.escrow.address, f.chainId, gigId, deliveryHash, 10000, 0b00111111, false);
    await expect(f.escrow.write.submitVerdict([gigId, 10000, 0b00111111, itemResultsHash, sig, report])).to.be.rejectedWith("ScoreMismatch");
  });

  it("computeScore matches popcount*10000/8 for all 256 inputs (circuit truth table)", async () => {
    const f = await loadFixture(deploy);
    for (let m = 0; m < 256; m++) {
      expect(await f.escrow.read.computeScore([m, 8])).to.equal(popcount(m) * 1250);
    }
    expect(await f.escrow.read.computeScore([0b111, 3])).to.equal(10000);
    expect(await f.escrow.read.computeScore([0b001, 3])).to.equal(3333);
  });

  it("cannot settle twice", async () => {
    const f = await loadFixture(deploy);
    const gigId = await toVerified(f, 0xff);
    await f.escrow.write.approveRelease([gigId], { account: f.client.account });
    await expect(f.escrow.write.approveRelease([gigId], { account: f.client.account })).to.be.rejectedWith("WrongState");
    await time.increase(100n * HOUR);
    await expect(f.escrow.write.timeoutRelease([gigId])).to.be.rejectedWith("WrongState");
  });

  it("open gig: first non-client to accept becomes the worker", async () => {
    const f = await loadFixture(deploy);
    const deadline = BigInt(await time.latest()) + 24n * HOUR;
    await f.escrow.write.createGig([checklistHash, ITEMS, PRICE, deadline, zeroAddress, metadata], { account: f.client.account });
    await f.escrow.write.fundGig([1n], { account: f.client.account });
    await expect(f.escrow.write.acceptGig([1n], { account: f.client.account })).to.be.rejectedWith("NotWorker");
    await f.escrow.write.acceptGig([1n], { account: f.stranger.account });
    expect((await f.escrow.read.getGig([1n])).worker).to.equal(getAddress(f.stranger.account.address));
  });

  it("reentrancy guard holds during payout", async () => {
    const [client, worker] = await hre.viem.getWalletClients();
    const evil = await hre.viem.deployContract("ReentrantToken");
    const escrow = await hre.viem.deployContract("SafeGigEscrow", [evil.address, verifierAccount.address]);
    const chainId = await (await hre.viem.getPublicClient()).getChainId();
    await evil.write.mint([client.account.address, PRICE]);
    await evil.write.approve([escrow.address, PRICE], { account: client.account });
    const deadline = BigInt(await time.latest()) + 24n * HOUR;
    await escrow.write.createGig([checklistHash, ITEMS, PRICE, deadline, worker.account.address, metadata], { account: client.account });
    await escrow.write.fundGig([1n], { account: client.account });
    await escrow.write.acceptGig([1n], { account: worker.account });
    await escrow.write.submitDelivery([1n, deliveryHash, "x"], { account: worker.account });
    const sig = await signVerdict(escrow.address, chainId, 1n, deliveryHash, 10000, 0xff, false);
    await escrow.write.submitVerdict([1n, 10000, 0xff, itemResultsHash, sig, report]);
    await evil.write.arm([escrow.address, 1n]);
    await escrow.write.approveRelease([1n], { account: client.account });
    expect(await evil.read.reentered()).to.equal(true);
    expect(await evil.read.reentrySucceeded()).to.equal(false);
    expect(await evil.read.balanceOf([escrow.address])).to.equal(0n);
  });
});

describe("SafeGigEscrow verdict report", () => {
  it("rejects a report that does not match the signed itemResultsHash, and emits the report", async () => {
    const f = await loadFixture(deploy);
    const gigId = await toDelivered(f);
    const sig = await signVerdict(f.escrow.address, f.chainId, gigId, deliveryHash, 10000, 0xff, false);
    await expect(f.escrow.write.submitVerdict([gigId, 10000, 0xff, itemResultsHash, sig, "tampered report"])).to.be.rejectedWith("BadReport");
    await f.escrow.write.submitVerdict([gigId, 10000, 0xff, itemResultsHash, sig, report]);
    const logs = await f.escrow.getEvents.VerdictSubmitted();
    expect(logs[0].args.report).to.equal(report);
  });
});

describe("SafeGigEscrow stored records (no log scans needed)", () => {
  it("stores metadata, latest report and dispute reason hashes", async () => {
    const f = await loadFixture(deploy);
    const gigId = await toVerified(f, 0xff);
    expect(await f.escrow.read.getMetadata([gigId])).to.equal(metadata);
    expect(await f.escrow.read.getReport([gigId])).to.equal(report);
    const r1 = keccak256(toHex("reason one"));
    await f.escrow.write.dispute([gigId, 6, r1], { account: f.worker.account });
    expect(await f.escrow.read.getDisputeReasons([gigId])).to.deep.equal([r1]);
    const finalReport = JSON.stringify({ final: true, items: "re-checked" });
    const finalHash = keccak256(toHex(finalReport));
    const sigFinal = await verifierAccount.signTypedData({
      domain: { name: "SafeGig", version: "1", chainId: f.chainId, verifyingContract: f.escrow.address },
      types: { Verdict: [
        { name: "gigId", type: "uint256" }, { name: "deliveryHash", type: "bytes32" }, { name: "scoreBps", type: "uint16" },
        { name: "passMask", type: "uint8" }, { name: "itemResultsHash", type: "bytes32" }, { name: "isFinal", type: "bool" },
      ] },
      primaryType: "Verdict",
      message: { gigId, deliveryHash, scoreBps: 10000, passMask: 0xff, itemResultsHash: finalHash, isFinal: true },
    });
    await f.escrow.write.submitFinalVerdict([gigId, 10000, 0xff, finalHash, sigFinal, finalReport]);
    expect(await f.escrow.read.getReport([gigId])).to.equal(finalReport);
  });
});
