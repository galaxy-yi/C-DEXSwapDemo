const { ethers } = require("hardhat");

async function main() {
  console.log("开始部署 DEX Swap Demo 合约...");
  
  // 获取部署者账户
  const [deployer] = await ethers.getSigners();
  console.log("部署者地址:", deployer.address);
  console.log("部署者余额:", ethers.formatEther(await deployer.provider.getBalance(deployer.address)), "ETH");
  
  // 部署 TokenA
  console.log("\n部署 TokenA...");
  const TokenA = await ethers.getContractFactory("TokenA");
  const tokenA = await TokenA.deploy();
  await tokenA.waitForDeployment();
  console.log("TokenA 部署地址:", await tokenA.getAddress());
  
  // 部署 TokenB
  console.log("\n部署 TokenB...");
  const TokenB = await ethers.getContractFactory("TokenB");
  const tokenB = await TokenB.deploy();
  await tokenB.waitForDeployment();
  console.log("TokenB 部署地址:", await tokenB.getAddress());
  
  // 部署 DEXFactory
  console.log("\n部署 DEXFactory...");
  const DEXFactory = await ethers.getContractFactory("DEXFactory");
  const factory = await DEXFactory.deploy();
  await factory.waitForDeployment();
  console.log("DEXFactory 部署地址:", await factory.getAddress());
  
  // 部署 DEXRouter
  console.log("\n部署 DEXRouter...");
  const DEXRouter = await ethers.getContractFactory("DEXRouter");
  const router = await DEXRouter.deploy(await factory.getAddress());
  await router.waitForDeployment();
  console.log("DEXRouter 部署地址:", await router.getAddress());
  
  // 创建交易对
  console.log("\n创建 TokenA/TokenB 交易对...");
  const createPairTx = await factory.createPair(await tokenA.getAddress(), await tokenB.getAddress());
  await createPairTx.wait();
  
  const pairAddress = await factory.getPair(await tokenA.getAddress(), await tokenB.getAddress());
  console.log("交易对地址:", pairAddress);
  
  // 给部署者一些代币用于测试
  console.log("\n铸造测试代币...");
  const mintAmount = ethers.parseEther("10000");
  await tokenA.mint(deployer.address, mintAmount);
  await tokenB.mint(deployer.address, mintAmount);
  
  console.log("TokenA 余额:", ethers.formatEther(await tokenA.balanceOf(deployer.address)));
  console.log("TokenB 余额:", ethers.formatEther(await tokenB.balanceOf(deployer.address)));
  
  // 保存合约地址到文件
  const contractAddresses = {
    tokenA: await tokenA.getAddress(),
    tokenB: await tokenB.getAddress(),
    factory: await factory.getAddress(),
    router: await router.getAddress(),
    pair: pairAddress,
    deployer: deployer.address
  };
  
  const fs = require('fs');
  fs.writeFileSync(
    './frontend/contract-addresses.json',
    JSON.stringify(contractAddresses, null, 2)
  );
  
  console.log("\n✅ 部署完成！合约地址已保存到 frontend/contract-addresses.json");
  console.log("\n📋 合约地址摘要:");
  console.log("TokenA:", contractAddresses.tokenA);
  console.log("TokenB:", contractAddresses.tokenB);
  console.log("Factory:", contractAddresses.factory);
  console.log("Router:", contractAddresses.router);
  console.log("Pair:", contractAddresses.pair);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });