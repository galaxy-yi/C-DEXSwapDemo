// Web3 工具函数
class Web3Utils {
    constructor() {
        this.provider = null;
        this.signer = null;
        this.contracts = {};
        this.contractAddresses = {};
        this.userAddress = null;
    }

    // 连接钱包
    async connectWallet() {
        if (typeof window.ethereum !== 'undefined') {
            try {
                await window.ethereum.request({ method: 'eth_requestAccounts' });
                this.provider = new ethers.providers.Web3Provider(window.ethereum);
                this.signer = this.provider.getSigner();
                this.userAddress = await this.signer.getAddress();
                
                // 监听账户变化
                window.ethereum.on('accountsChanged', (accounts) => {
                    if (accounts.length === 0) {
                        this.disconnect();
                    } else {
                        window.location.reload();
                    }
                });
                
                // 监听网络变化
                window.ethereum.on('chainChanged', () => {
                    window.location.reload();
                });
                
                return this.userAddress;
            } catch (error) {
                console.error('连接钱包失败:', error);
                throw error;
            }
        } else {
            throw new Error('请安装 MetaMask!');
        }
    }

    // 断开连接
    disconnect() {
        this.provider = null;
        this.signer = null;
        this.userAddress = null;
        this.contracts = {};
    }

    // 加载合约地址
    async loadContractAddresses() {
        try {
            const response = await fetch('./contract-addresses.json');
            this.contractAddresses = await response.json();
            return this.contractAddresses;
        } catch (error) {
            console.error('加载合约地址失败:', error);
            throw new Error('请先部署合约!');
        }
    }

    // 初始化合约
    async initializeContracts() {
        if (!this.signer) {
            throw new Error('请先连接钱包!');
        }

        await this.loadContractAddresses();

        // ERC20 ABI (简化版)
        const erc20ABI = [
            "function balanceOf(address owner) view returns (uint256)",
            "function transfer(address to, uint256 amount) returns (bool)",
            "function transferFrom(address from, address to, uint256 amount) returns (bool)",
            "function approve(address spender, uint256 amount) returns (bool)",
            "function allowance(address owner, address spender) view returns (uint256)",
            "function decimals() view returns (uint8)",
            "function symbol() view returns (string)",
            "function name() view returns (string)"
        ];

        // DEXRouter ABI (简化版)
        const routerABI = [
            "function addLiquidity(address tokenA, address tokenB, uint amountADesired, uint amountBDesired, uint amountAMin, uint amountBMin, address to, uint deadline) returns (uint amountA, uint amountB, uint liquidity)",
            "function removeLiquidity(address tokenA, address tokenB, uint liquidity, uint amountAMin, uint amountBMin, address to, uint deadline) returns (uint amountA, uint amountB)",
            "function swapExactTokensForTokens(uint amountIn, uint amountOutMin, address[] path, address to, uint deadline) returns (uint[] amounts)",
            "function getAmountsOut(uint amountIn, address[] path) view returns (uint[] amounts)",
            "function getAmountsIn(uint amountOut, address[] path) view returns (uint[] amounts)",
            "function getReserves(address tokenA, address tokenB) view returns (uint reserveA, uint reserveB)"
        ];

        // DEXPair ABI (简化版)
        const pairABI = [
            "function getReserves() view returns (uint112 reserve0, uint112 reserve1, uint32 blockTimestampLast)",
            "function totalSupply() view returns (uint256)",
            "function balanceOf(address owner) view returns (uint256)",
            "function token0() view returns (address)",
            "function token1() view returns (address)"
        ];

        // 初始化合约实例
        this.contracts.tokenA = new ethers.Contract(this.contractAddresses.tokenA, erc20ABI, this.signer);
        this.contracts.tokenB = new ethers.Contract(this.contractAddresses.tokenB, erc20ABI, this.signer);
        this.contracts.router = new ethers.Contract(this.contractAddresses.router, routerABI, this.signer);
        this.contracts.pair = new ethers.Contract(this.contractAddresses.pair, pairABI, this.signer);
    }

    // 获取代币余额
    async getTokenBalance(tokenAddress) {
        if (!this.userAddress) return '0';
        
        const contract = tokenAddress === this.contractAddresses.tokenA ? 
            this.contracts.tokenA : this.contracts.tokenB;
        
        const balance = await contract.balanceOf(this.userAddress);
        return ethers.utils.formatEther(balance);
    }

    // 获取流动性池储备
    async getReserves() {
        try {
            const reserves = await this.contracts.pair.getReserves();
            const token0 = await this.contracts.pair.token0();
            
            let reserveA, reserveB;
            if (token0.toLowerCase() === this.contractAddresses.tokenA.toLowerCase()) {
                reserveA = ethers.utils.formatEther(reserves.reserve0);
                reserveB = ethers.utils.formatEther(reserves.reserve1);
            } else {
                reserveA = ethers.utils.formatEther(reserves.reserve1);
                reserveB = ethers.utils.formatEther(reserves.reserve0);
            }
            
            return { reserveA, reserveB };
        } catch (error) {
            console.error('获取储备失败:', error);
            return { reserveA: '0', reserveB: '0' };
        }
    }

    // 获取LP代币余额
    async getLPBalance() {
        if (!this.userAddress) return '0';
        
        try {
            const balance = await this.contracts.pair.balanceOf(this.userAddress);
            return ethers.utils.formatEther(balance);
        } catch (error) {
            console.error('获取LP余额失败:', error);
            return '0';
        }
    }

    // 获取总流动性
    async getTotalLiquidity() {
        try {
            const totalSupply = await this.contracts.pair.totalSupply();
            return ethers.utils.formatEther(totalSupply);
        } catch (error) {
            console.error('获取总流动性失败:', error);
            return '0';
        }
    }

    // 计算交换输出
    async getAmountOut(amountIn, tokenIn, tokenOut) {
        if (!amountIn || amountIn === '0') return '0';
        
        try {
            const path = [tokenIn, tokenOut];
            const amounts = await this.contracts.router.getAmountsOut(
                ethers.utils.parseEther(amountIn),
                path
            );
            return ethers.utils.formatEther(amounts[1]);
        } catch (error) {
            console.error('计算输出失败:', error);
            return '0';
        }
    }

    // 检查并批准代币
    async approveToken(tokenAddress, spenderAddress, amount) {
        const contract = tokenAddress === this.contractAddresses.tokenA ? 
            this.contracts.tokenA : this.contracts.tokenB;
        
        const allowance = await contract.allowance(this.userAddress, spenderAddress);
        const amountWei = ethers.utils.parseEther(amount);
        
        if (allowance.lt(amountWei)) {
            const tx = await contract.approve(spenderAddress, ethers.constants.MaxUint256);
            await tx.wait();
        }
    }

    // 执行交换
    async swapTokens(amountIn, amountOutMin, tokenIn, tokenOut) {
        try {
            // 批准代币
            await this.approveToken(tokenIn, this.contractAddresses.router, amountIn);
            
            const path = [tokenIn, tokenOut];
            const deadline = Math.floor(Date.now() / 1000) + 1800; // 30分钟后过期
            
            const tx = await this.contracts.router.swapExactTokensForTokens(
                ethers.utils.parseEther(amountIn),
                ethers.utils.parseEther(amountOutMin),
                path,
                this.userAddress,
                deadline
            );
            
            return await tx.wait();
        } catch (error) {
            console.error('交换失败:', error);
            throw error;
        }
    }

    // 添加流动性
    async addLiquidity(amountA, amountB) {
        try {
            // 批准两个代币
            await this.approveToken(this.contractAddresses.tokenA, this.contractAddresses.router, amountA);
            await this.approveToken(this.contractAddresses.tokenB, this.contractAddresses.router, amountB);
            
            const deadline = Math.floor(Date.now() / 1000) + 1800;
            const amountAMin = ethers.utils.parseEther((parseFloat(amountA) * 0.95).toString()); // 5% 滑点
            const amountBMin = ethers.utils.parseEther((parseFloat(amountB) * 0.95).toString());
            
            const tx = await this.contracts.router.addLiquidity(
                this.contractAddresses.tokenA,
                this.contractAddresses.tokenB,
                ethers.utils.parseEther(amountA),
                ethers.utils.parseEther(amountB),
                amountAMin,
                amountBMin,
                this.userAddress,
                deadline
            );
            
            return await tx.wait();
        } catch (error) {
            console.error('添加流动性失败:', error);
            throw error;
        }
    }

    // 移除流动性
    async removeLiquidity(liquidity) {
        try {
            // 批准LP代币
            const tx1 = await this.contracts.pair.approve(
                this.contractAddresses.router,
                ethers.utils.parseEther(liquidity)
            );
            await tx1.wait();
            
            const deadline = Math.floor(Date.now() / 1000) + 1800;
            
            const tx = await this.contracts.router.removeLiquidity(
                this.contractAddresses.tokenA,
                this.contractAddresses.tokenB,
                ethers.utils.parseEther(liquidity),
                0, // 最小数量设为0，实际应用中应该设置合理的滑点
                0,
                this.userAddress,
                deadline
            );
            
            return await tx.wait();
        } catch (error) {
            console.error('移除流动性失败:', error);
            throw error;
        }
    }

    // 格式化地址显示
    formatAddress(address) {
        if (!address) return '--';
        return `${address.slice(0, 6)}...${address.slice(-4)}`;
    }

    // 格式化数字显示
    formatNumber(number, decimals = 4) {
        if (!number || number === '0') return '0';
        const num = parseFloat(number);
        if (num < 0.0001) return '< 0.0001';
        return num.toFixed(decimals);
    }
}

// 全局实例
const web3Utils = new Web3Utils();