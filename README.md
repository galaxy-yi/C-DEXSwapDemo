# DEX Swap Demo (简化版 Uniswap V2)

这是一个简化版的去中心化交易所(DEX)演示项目，基于 Uniswap V2 的核心概念实现。

## 项目结构

```
C-DEXSwapDemo/
├── contracts/          # 智能合约
│   ├── DEXFactory.sol
│   ├── DEXPair.sol
│   ├── DEXRouter.sol
│   └── tokens/
│       ├── TokenA.sol
│       └── TokenB.sol
├── frontend/           # 前端界面
│   ├── index.html
│   ├── style.css
│   ├── script.js
│   └── web3-utils.js
├── scripts/            # 部署脚本
│   └── deploy.js
├── hardhat.config.js   # Hardhat 配置
├── package.json
└── README.md
```

## 功能特性

- ✅ 流动性池创建
- ✅ 添加/移除流动性
- ✅ 代币交换
- ✅ 价格计算
- ✅ 简洁的 Web 界面

## 快速开始

1. 安装依赖
```bash
npm install
```

2. 编译合约
```bash
npx hardhat compile
```

3. 部署到本地网络
```bash
npx hardhat node
npx hardhat run scripts/deploy.js --network localhost
```

4. 打开前端界面
```bash
cd frontend
python -m http.server 8000
```

然后访问 http://localhost:8000

## 注意事项

这是一个演示项目，仅用于学习目的，不应在生产环境中使用。