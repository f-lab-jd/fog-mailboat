import { ethers, network } from "hardhat";

/**
 * Read-only Sepolia readiness check. Sends no transaction and never prints the private key.
 * Usage: npm run preflight:sepolia
 */
async function main() {
  const signers = await ethers.getSigners();
  if (signers.length === 0) {
    throw new Error("DEPLOYER_PRIVATE_KEY is not set in .env (copy .env.example to .env first).");
  }
  const deployer = signers[0];
  const [balance, fee, chain] = await Promise.all([
    ethers.provider.getBalance(deployer.address),
    ethers.provider.getFeeData(),
    ethers.provider.getNetwork(),
  ]);
  const gasPrice = fee.maxFeePerGas ?? fee.gasPrice ?? 0n;
  // Deploy (~2.45M) + 3 playtest rounds (~0.7M each) with 2x headroom.
  const budgetGas = 2n * (2_450_000n + 3n * 700_000n);
  const needed = gasPrice * budgetGas;

  console.log(`Network  : ${network.name} (chainId=${chain.chainId})`);
  console.log(`Deployer : ${deployer.address}`);
  console.log(`Balance  : ${ethers.formatEther(balance)} ETH`);
  console.log(`Gas price: ${ethers.formatUnits(gasPrice, "gwei")} gwei`);
  console.log(`Needed   : ~${ethers.formatEther(needed)} ETH (deploy + 3 rounds, 2x headroom)`);
  if (chain.chainId !== 11155111n) throw new Error("Not connected to Sepolia (chainId 11155111).");
  if (balance < needed) {
    console.log("\nNOT READY: fund this address with Sepolia ETH, then rerun.");
    process.exitCode = 1;
    return;
  }
  console.log("\nREADY: run `npm run deploy:sepolia && npm run playtest:sepolia`.");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
