// 主要应用逻辑
class DEXApp {
    constructor() {
        this.isConnected = false;
        this.currentSwapDirection = true; // true: A->B, false: B->A
        this.init();
    }

    async init() {
        this.bindEvents();
        this.updateUI();
        
        // 尝试自动连接钱包
        if (typeof window.ethereum !== 'undefined') {
            try {
                const accounts = await window.ethereum.request({ method: 'eth_accounts' });
                if (accounts.length > 0) {
                    await this.connectWallet();
                }
            } catch (error) {
                console.log('自动连接失败:', error);
            }
        }
    }

    bindEvents() {
        // 钱包连接
        document.getElementById('connectWallet').addEventListener('click', () => this.connectWallet());
        
        // 标签页切换
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => this.switchTab(e.target.dataset.tab));
        });
        
        // 流动性标签页切换
        document.querySelectorAll('.liquidity-tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => this.switchLiquidityTab(e.target.dataset.tab));
        });
        
        // 交换方向切换
        document.getElementById('swapDirection').addEventListener('click', () => this.swapDirection());
        
        // 交换输入监听
        document.getElementById('swapFromAmount').addEventListener('input', (e) => this.onSwapAmountChange(e.target.value));
        
        // 交换按钮
        document.getElementById('swapBtn').addEventListener('click', () => this.executeSwap());
        
        // 流动性输入监听
        document.getElementById('addTokenAAmount').addEventListener('input', (e) => this.onLiquidityAmountChange('A', e.target.value));
        document.getElementById('addTokenBAmount').addEventListener('input', (e) => this.onLiquidityAmountChange('B', e.target.value));
        
        // 添加流动性按钮
        document.getElementById('addLiquidityBtn').addEventListener('click', () => this.addLiquidity());
        
        // 移除流动性滑块
        document.getElementById('removeSlider').addEventListener('input', (e) => this.onRemoveSliderChange(e.target.value));
        
        // 百分比按钮
        document.querySelectorAll('.percentage-btn').forEach(btn => {
            btn.addEventListener('click', (e) => this.setRemovePercentage(e.target.dataset.percent));
        });
        
        // 移除流动性按钮
        document.getElementById('removeLiquidityBtn').addEventListener('click', () => this.removeLiquidity());
        
        // 通知关闭
        document.getElementById('closeNotification').addEventListener('click', () => this.hideNotification());
    }

    async connectWallet() {
        try {
            this.showLoading('连接钱包中...');
            
            const address = await web3Utils.connectWallet();
            await web3Utils.initializeContracts();
            
            this.isConnected = true;
            document.getElementById('connectWallet').style.display = 'none';
            document.getElementById('walletAddress').style.display = 'block';
            document.getElementById('walletAddress').textContent = web3Utils.formatAddress(address);
            
            await this.updateAllData();
            this.showNotification('钱包连接成功!', 'success');
            
        } catch (error) {
            console.error('连接钱包失败:', error);
            this.showNotification('连接钱包失败: ' + error.message, 'error');
        } finally {
            this.hideLoading();
        }
    }

    switchTab(tabName) {
        // 更新标签按钮状态
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');
        
        // 显示对应内容
        document.querySelectorAll('.tab-content').forEach(content => {
            content.classList.remove('active');
        });
        document.getElementById(tabName).classList.add('active');
        
        // 如果切换到信息页面，更新数据
        if (tabName === 'info' && this.isConnected) {
            this.updatePoolInfo();
        }
    }

    switchLiquidityTab(tabName) {
        document.querySelectorAll('.liquidity-tab-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');
        
        document.querySelectorAll('.liquidity-tab-content').forEach(content => {
            content.classList.remove('active');
        });
        document.getElementById(tabName).classList.add('active');
        
        if (tabName === 'remove' && this.isConnected) {
            this.updateRemoveLiquidityData();
        }
    }

    swapDirection() {
        this.currentSwapDirection = !this.currentSwapDirection;
        
        const fromToken = document.getElementById('swapFromToken');
        const toToken = document.getElementById('swapToToken');
        const fromAmount = document.getElementById('swapFromAmount');
        const toAmount = document.getElementById('swapToAmount');
        
        // 交换选择的代币
        const tempValue = fromToken.value;
        fromToken.value = toToken.value;
        toToken.value = tempValue;
        
        // 清空输入
        fromAmount.value = '';
        toAmount.value = '';
        
        this.updateSwapBalances();
    }

    async onSwapAmountChange(amount) {
        if (!this.isConnected || !amount || amount === '0') {
            document.getElementById('swapToAmount').value = '';
            return;
        }
        
        try {
            const fromToken = document.getElementById('swapFromToken').value;
            const toToken = document.getElementById('swapToToken').value;
            
            const fromAddress = fromToken === 'tokenA' ? web3Utils.contractAddresses.tokenA : web3Utils.contractAddresses.tokenB;
            const toAddress = toToken === 'tokenA' ? web3Utils.contractAddresses.tokenA : web3Utils.contractAddresses.tokenB;
            
            const outputAmount = await web3Utils.getAmountOut(amount, fromAddress, toAddress);
            document.getElementById('swapToAmount').value = web3Utils.formatNumber(outputAmount);
            
            // 更新价格影响和最小接收
            this.updateSwapInfo(amount, outputAmount);
            
        } catch (error) {
            console.error('计算输出失败:', error);
            document.getElementById('swapToAmount').value = '';
        }
    }

    updateSwapInfo(amountIn, amountOut) {
        // 简化的价格影响计算
        const priceImpact = '< 0.01%'; // 实际应用中需要更复杂的计算
        const minimumReceived = (parseFloat(amountOut) * 0.995).toFixed(4); // 0.5% 滑点
        
        document.getElementById('priceImpact').textContent = priceImpact;
        document.getElementById('minimumReceived').textContent = minimumReceived;
    }

    async executeSwap() {
        if (!this.isConnected) {
            this.showNotification('请先连接钱包', 'warning');
            return;
        }
        
        const fromAmount = document.getElementById('swapFromAmount').value;
        const toAmount = document.getElementById('swapToAmount').value;
        
        if (!fromAmount || !toAmount) {
            this.showNotification('请输入交换数量', 'warning');
            return;
        }
        
        try {
            this.showLoading('执行交换中...');
            
            const fromToken = document.getElementById('swapFromToken').value;
            const toToken = document.getElementById('swapToToken').value;
            
            const fromAddress = fromToken === 'tokenA' ? web3Utils.contractAddresses.tokenA : web3Utils.contractAddresses.tokenB;
            const toAddress = toToken === 'tokenA' ? web3Utils.contractAddresses.tokenA : web3Utils.contractAddresses.tokenB;
            
            const minimumReceived = (parseFloat(toAmount) * 0.995).toString(); // 0.5% 滑点
            
            await web3Utils.swapTokens(fromAmount, minimumReceived, fromAddress, toAddress);
            
            this.showNotification('交换成功!', 'success');
            
            // 清空输入并更新余额
            document.getElementById('swapFromAmount').value = '';
            document.getElementById('swapToAmount').value = '';
            await this.updateAllData();
            
        } catch (error) {
            console.error('交换失败:', error);
            this.showNotification('交换失败: ' + error.message, 'error');
        } finally {
            this.hideLoading();
        }
    }

    async onLiquidityAmountChange(token, amount) {
        if (!this.isConnected || !amount) return;
        
        try {
            const reserves = await web3Utils.getReserves();
            const reserveA = parseFloat(reserves.reserveA);
            const reserveB = parseFloat(reserves.reserveB);
            
            if (reserveA > 0 && reserveB > 0) {
                if (token === 'A') {
                    const calculatedB = (parseFloat(amount) * reserveB / reserveA).toFixed(6);
                    document.getElementById('addTokenBAmount').value = calculatedB;
                } else {
                    const calculatedA = (parseFloat(amount) * reserveA / reserveB).toFixed(6);
                    document.getElementById('addTokenAAmount').value = calculatedA;
                }
            }
            
            this.updateLiquidityInfo();
            
        } catch (error) {
            console.error('计算流动性失败:', error);
        }
    }

    async updateLiquidityInfo() {
        if (!this.isConnected) return;
        
        try {
            const reserves = await web3Utils.getReserves();
            const reserveA = parseFloat(reserves.reserveA);
            const reserveB = parseFloat(reserves.reserveB);
            
            if (reserveA > 0 && reserveB > 0) {
                const price = (reserveB / reserveA).toFixed(6);
                document.getElementById('currentPrice').textContent = `1 TKA = ${price} TKB`;
            } else {
                document.getElementById('currentPrice').textContent = '新池子';
            }
            
            // 简化的池份额计算
            document.getElementById('poolShare').textContent = '< 0.01%';
            
        } catch (error) {
            console.error('更新流动性信息失败:', error);
        }
    }

    async addLiquidity() {
        if (!this.isConnected) {
            this.showNotification('请先连接钱包', 'warning');
            return;
        }
        
        const amountA = document.getElementById('addTokenAAmount').value;
        const amountB = document.getElementById('addTokenBAmount').value;
        
        if (!amountA || !amountB) {
            this.showNotification('请输入流动性数量', 'warning');
            return;
        }
        
        try {
            this.showLoading('添加流动性中...');
            
            await web3Utils.addLiquidity(amountA, amountB);
            
            this.showNotification('添加流动性成功!', 'success');
            
            // 清空输入并更新数据
            document.getElementById('addTokenAAmount').value = '';
            document.getElementById('addTokenBAmount').value = '';
            await this.updateAllData();
            
        } catch (error) {
            console.error('添加流动性失败:', error);
            this.showNotification('添加流动性失败: ' + error.message, 'error');
        } finally {
            this.hideLoading();
        }
    }

    onRemoveSliderChange(percentage) {
        document.getElementById('removePercentage').textContent = percentage;
        this.updateRemovePreview(percentage);
        
        // 更新百分比按钮状态
        document.querySelectorAll('.percentage-btn').forEach(btn => {
            btn.classList.remove('active');
            if (btn.dataset.percent === percentage) {
                btn.classList.add('active');
            }
        });
    }

    setRemovePercentage(percentage) {
        document.getElementById('removeSlider').value = percentage;
        document.getElementById('removePercentage').textContent = percentage;
        this.updateRemovePreview(percentage);
        
        // 更新按钮状态
        document.querySelectorAll('.percentage-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        document.querySelector(`[data-percent="${percentage}"]`).classList.add('active');
    }

    async updateRemovePreview(percentage) {
        if (!this.isConnected) return;
        
        try {
            const lpBalance = await web3Utils.getLPBalance();
            const removeAmount = parseFloat(lpBalance) * parseFloat(percentage) / 100;
            
            // 简化的预览计算
            const reserves = await web3Utils.getReserves();
            const totalLiquidity = await web3Utils.getTotalLiquidity();
            
            if (parseFloat(totalLiquidity) > 0) {
                const shareRatio = removeAmount / parseFloat(totalLiquidity);
                const receiveA = parseFloat(reserves.reserveA) * shareRatio;
                const receiveB = parseFloat(reserves.reserveB) * shareRatio;
                
                document.getElementById('receiveTokenA').textContent = web3Utils.formatNumber(receiveA.toString());
                document.getElementById('receiveTokenB').textContent = web3Utils.formatNumber(receiveB.toString());
            }
            
        } catch (error) {
            console.error('更新移除预览失败:', error);
        }
    }

    async updateRemoveLiquidityData() {
        if (!this.isConnected) return;
        
        try {
            const lpBalance = await web3Utils.getLPBalance();
            document.getElementById('lpBalance').textContent = web3Utils.formatNumber(lpBalance);
            
            // 重置滑块
            document.getElementById('removeSlider').value = 0;
            document.getElementById('removePercentage').textContent = '0';
            this.updateRemovePreview(0);
            
        } catch (error) {
            console.error('更新移除流动性数据失败:', error);
        }
    }

    async removeLiquidity() {
        if (!this.isConnected) {
            this.showNotification('请先连接钱包', 'warning');
            return;
        }
        
        const percentage = document.getElementById('removeSlider').value;
        
        if (percentage === '0') {
            this.showNotification('请选择移除数量', 'warning');
            return;
        }
        
        try {
            this.showLoading('移除流动性中...');
            
            const lpBalance = await web3Utils.getLPBalance();
            const removeAmount = (parseFloat(lpBalance) * parseFloat(percentage) / 100).toString();
            
            await web3Utils.removeLiquidity(removeAmount);
            
            this.showNotification('移除流动性成功!', 'success');
            
            // 重置并更新数据
            document.getElementById('removeSlider').value = 0;
            document.getElementById('removePercentage').textContent = '0';
            await this.updateAllData();
            
        } catch (error) {
            console.error('移除流动性失败:', error);
            this.showNotification('移除流动性失败: ' + error.message, 'error');
        } finally {
            this.hideLoading();
        }
    }

    async updateAllData() {
        if (!this.isConnected) return;
        
        await Promise.all([
            this.updateBalances(),
            this.updateSwapBalances(),
            this.updatePoolInfo(),
            this.updateLiquidityInfo()
        ]);
    }

    async updateBalances() {
        try {
            const balanceA = await web3Utils.getTokenBalance(web3Utils.contractAddresses.tokenA);
            const balanceB = await web3Utils.getTokenBalance(web3Utils.contractAddresses.tokenB);
            
            document.getElementById('tokenABalance').textContent = `余额: ${web3Utils.formatNumber(balanceA)}`;
            document.getElementById('tokenBBalance').textContent = `余额: ${web3Utils.formatNumber(balanceB)}`;
            
        } catch (error) {
            console.error('更新余额失败:', error);
        }
    }

    async updateSwapBalances() {
        try {
            const fromToken = document.getElementById('swapFromToken').value;
            const toToken = document.getElementById('swapToToken').value;
            
            const fromAddress = fromToken === 'tokenA' ? web3Utils.contractAddresses.tokenA : web3Utils.contractAddresses.tokenB;
            const toAddress = toToken === 'tokenA' ? web3Utils.contractAddresses.tokenA : web3Utils.contractAddresses.tokenB;
            
            const fromBalance = await web3Utils.getTokenBalance(fromAddress);
            const toBalance = await web3Utils.getTokenBalance(toAddress);
            
            document.getElementById('fromBalance').textContent = `余额: ${web3Utils.formatNumber(fromBalance)}`;
            document.getElementById('toBalance').textContent = `余额: ${web3Utils.formatNumber(toBalance)}`;
            
        } catch (error) {
            console.error('更新交换余额失败:', error);
        }
    }

    async updatePoolInfo() {
        try {
            const reserves = await web3Utils.getReserves();
            const totalLiquidity = await web3Utils.getTotalLiquidity();
            
            document.getElementById('reserveA').textContent = web3Utils.formatNumber(reserves.reserveA);
            document.getElementById('reserveB').textContent = web3Utils.formatNumber(reserves.reserveB);
            document.getElementById('totalLiquidity').textContent = web3Utils.formatNumber(totalLiquidity);
            
            const reserveA = parseFloat(reserves.reserveA);
            const reserveB = parseFloat(reserves.reserveB);
            
            if (reserveA > 0 && reserveB > 0) {
                const rate = (reserveB / reserveA).toFixed(6);
                document.getElementById('exchangeRate').textContent = `1 TKA = ${rate} TKB`;
            } else {
                document.getElementById('exchangeRate').textContent = '--';
            }
            
            // 更新合约地址
            document.getElementById('tokenAAddress').textContent = web3Utils.formatAddress(web3Utils.contractAddresses.tokenA);
            document.getElementById('tokenBAddress').textContent = web3Utils.formatAddress(web3Utils.contractAddresses.tokenB);
            document.getElementById('factoryAddress').textContent = web3Utils.formatAddress(web3Utils.contractAddresses.factory);
            document.getElementById('routerAddress').textContent = web3Utils.formatAddress(web3Utils.contractAddresses.router);
            document.getElementById('pairAddress').textContent = web3Utils.formatAddress(web3Utils.contractAddresses.pair);
            
        } catch (error) {
            console.error('更新池信息失败:', error);
        }
    }

    updateUI() {
        // 初始化UI状态
        if (!this.isConnected) {
            document.querySelectorAll('.balance').forEach(el => {
                el.textContent = '余额: --';
            });
        }
    }

    showLoading(message = '加载中...') {
        const loading = document.getElementById('loading');
        loading.querySelector('p').textContent = message;
        loading.style.display = 'flex';
    }

    hideLoading() {
        document.getElementById('loading').style.display = 'none';
    }

    showNotification(message, type = 'info') {
        const notification = document.getElementById('notification');
        const messageEl = document.getElementById('notificationMessage');
        
        messageEl.textContent = message;
        notification.className = `notification ${type}`;
        notification.style.display = 'block';
        
        // 3秒后自动隐藏
        setTimeout(() => {
            this.hideNotification();
        }, 3000);
    }

    hideNotification() {
        document.getElementById('notification').style.display = 'none';
    }
}

// 初始化应用
document.addEventListener('DOMContentLoaded', () => {
    new DEXApp();
});