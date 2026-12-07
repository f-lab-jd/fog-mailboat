import { ethers, network } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  const [deployer] = await ethers.getSigners();
  const balance = await ethers.provider.getBalance(deployer.address);

  console.log("=======================================================");
  console.log(" Fog Mailboat — FHEVM Deployment");
  console.log("=======================================================");
  console.log(`Network : ${network.name} (chainId=${network.config.chainId ?? "unknown"})`);
  console.log(`Deployer: ${deployer.address}`);
  console.log(`Balance : ${ethers.formatEther(balance)} ETH`);

  if (network.name === "sepolia" && balance === 0n) {
    throw new Error(
      "Deployer balance is 0 Sepolia ETH. Fund your test wallet from a Sepolia faucet before deploying."
    );
  }

  const Factory = await ethers.getContractFactory("FogMailboat");
  const startMs = Date.now();
  const contract = await Factory.deploy();
  const deployTx = contract.deploymentTransaction();
  await contract.waitForDeployment();
  const elapsedMs = Date.now() - startMs;

  const address = await contract.getAddress();
  const receipt = deployTx ? await deployTx.wait() : null;

  console.log(`Contract: ${address}`);
  console.log(`Tx Hash : ${deployTx?.hash ?? "n/a"}`);
  console.log(`Gas Used: ${receipt?.gasUsed?.toString() ?? "n/a"}`);
  console.log(`Elapsed : ${elapsedMs} ms`);

  const deploymentRecord = {
    network: network.name,
    chainId: Number((await ethers.provider.getNetwork()).chainId),
    contractName: "FogMailboat",
    address,
    deployer: deployer.address,
    txHash: deployTx?.hash ?? null,
    gasUsed: receipt?.gasUsed?.toString() ?? null,
    deployedAt: new Date().toISOString(),
  };

  const outDir = path.join(__dirname, "..", "deployments");
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, `${network.name}.json`);
  fs.writeFileSync(outPath, JSON.stringify(deploymentRecord, null, 2) + "\n");
  console.log(`Saved   : ${outPath}`);

  // Also sync ABI to frontend if frontend directory exists
  const artifactPath = path.join(
    __dirname,
    "..",
    "artifacts",
    "contracts",
    "FogMailboat.sol",
    "FogMailboat.json"
  );
  const frontendAbiDir = path.join(__dirname, "..", "frontend", "src", "abi");
  if (fs.existsSync(artifactPath) && fs.existsSync(path.join(__dirname, "..", "frontend", "src"))) {
    fs.mkdirSync(frontendAbiDir, { recursive: true });
    const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf-8"));
    fs.writeFileSync(
      path.join(frontendAbiDir, "FogMailboat.json"),
      JSON.stringify({ abi: artifact.abi }, null, 2) + "\n"
    );
    console.log(`Synced  : frontend/src/abi/FogMailboat.json`);
  }

  if (network.name === "sepolia") {
    console.log("\nNext steps:");
    console.log(`  1. Set VITE_CONTRACT_ADDRESS=${address} in frontend/.env.local`);
    console.log(`  2. Verify on Etherscan: npx hardhat verify --network sepolia ${address}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
