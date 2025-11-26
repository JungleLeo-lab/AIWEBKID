// 全局变量
let hands;
let camera;
let videoElement;
let canvasElement;
let canvasCtx;
let gameCanvas;
let gameCtx;
let isHandDetected = false;
let indexFingerTip = null;
let handLandmarks = null; // 保存手部关键点，用于检测握拳

// 游戏状态
let slideGame = {
    slider: null,
    track: null,
    isCompleted: false,
    unlockThreshold: 0.85 // 解锁阈值 (85% track width)
};
let isDragging = false;

// 图片资源
const ernieImg = new Image();
ernieImg.src = 'ernie.png';

// 画布尺寸
let GAME_WIDTH = window.innerWidth;
let GAME_HEIGHT = window.innerHeight;

// 磁吸设置
const SNAP_DISTANCE = 80; // 判定手指靠近滑块的距离

// 初始化
document.addEventListener('DOMContentLoaded', () => {
    initializeElements();
    setupEventListeners();
    createGameElements();
});

// 窗口大小改变时更新
window.addEventListener('resize', () => {
    GAME_WIDTH = window.innerWidth;
    GAME_HEIGHT = window.innerHeight;
    gameCanvas.width = GAME_WIDTH;
    gameCanvas.height = GAME_HEIGHT;
    canvasElement.width = GAME_WIDTH;
    canvasElement.height = GAME_HEIGHT;
    createGameElements(); // 重新计算布局
});

function initializeElements() {
    videoElement = document.getElementById('video');
    canvasElement = document.getElementById('canvas');
    canvasCtx = canvasElement.getContext('2d');
    gameCanvas = document.getElementById('game-canvas');
    gameCtx = gameCanvas.getContext('2d');
    
    // 设置画布尺寸
    gameCanvas.width = GAME_WIDTH;
    gameCanvas.height = GAME_HEIGHT;
    canvasElement.width = GAME_WIDTH;
    canvasElement.height = GAME_HEIGHT;
}

function setupEventListeners() {
    document.getElementById('start-camera').addEventListener('click', startCamera);
    
    // AI界面的控制
    const functionRadios = document.querySelectorAll('input[name="function"]');
    functionRadios.forEach(radio => {
        radio.addEventListener('change', updateActivationChart);
    });
    
    // 参数滑块
    ['x1', 'x2', 'x3'].forEach(id => {
        const slider = document.getElementById(id);
        slider.addEventListener('input', (e) => {
            document.getElementById(`${id}-value`).textContent = e.target.value;
            updateNeuralNetwork();
        });
    });
    
    document.getElementById('back-to-game').addEventListener('click', () => {
        document.getElementById('ai-container').classList.remove('active');
        document.getElementById('game-container').classList.add('active');
    });
}

// ==================== 手势识别部分 ====================

async function startCamera() {
    try {
        document.getElementById('start-camera').style.display = 'none';
        document.getElementById('hand-status').textContent = '正在初始化...';
        
        // 初始化MediaPipe Hands
        hands = new Hands({
            locateFile: (file) => {
                return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
            }
        });
        
        hands.setOptions({
            maxNumHands: 1,
            modelComplexity: 1,
            minDetectionConfidence: 0.5,
            minTrackingConfidence: 0.5
        });
        
        hands.onResults(onHandResults);
        
        // 启动摄像头
        camera = new Camera(videoElement, {
            onFrame: async () => {
                await hands.send({ image: videoElement });
            },
            width: 640,
            height: 480
        });
        
        await camera.start();
        
        // 设置canvas尺寸
        canvasElement.width = 320;
        canvasElement.height = 240;
        
        document.getElementById('hand-status').textContent = '手势追踪中...';
        
        // 开始游戏循环
        gameLoop();
        
    } catch (error) {
        console.error('摄像头启动失败:', error);
        alert('无法启动摄像头，请检查权限设置！');
        document.getElementById('start-camera').style.display = 'block';
    }
}

function onHandResults(results) {
    // 清除画布
    canvasCtx.save();
    canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);
    
    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        isHandDetected = true;
        const landmarks = results.multiHandLandmarks[0];
        handLandmarks = landmarks; // 保存landmarks用于握拳检测
        
        // 绘制手部骨骼（绿色）
        drawConnectors(canvasCtx, landmarks, HAND_CONNECTIONS, {
            color: '#00FF00',
            lineWidth: 3
        });
        drawLandmarks(canvasCtx, landmarks, {
            color: '#FF0000',
            lineWidth: 1,
            radius: 3
        });
        
        // 获取食指指尖位置（landmark 8）
        const indexTip = landmarks[8];
        
        // 转换坐标到游戏画布空间
        indexFingerTip = {
            x: (1 - indexTip.x) * GAME_WIDTH, // 镜像翻转
            y: indexTip.y * GAME_HEIGHT
        };
        
        // 检测是否握拳
        const isFist = detectFist(landmarks);
        
        // 更新状态显示
        if (isFist) {
            document.getElementById('hand-status').textContent = '检测到握拳 ✊';
            document.getElementById('gesture-hint').textContent = isDragging ? 
                '释放滑块' : 
                '握拳释放';
        } else {
            document.getElementById('hand-status').textContent = '检测到食指 👆';
            document.getElementById('gesture-hint').textContent = isDragging ? 
                '向右拖动解锁' : 
                '用食指黏住图标';
        }
    } else {
        isHandDetected = false;
        indexFingerTip = null;
        handLandmarks = null;
        document.getElementById('hand-status').textContent = '未检测到手势';
        document.getElementById('gesture-hint').textContent = '伸出手指';
    }
    
    canvasCtx.restore();
}

// 检测是否握拳
function detectFist(landmarks) {
    if (!landmarks) return false;
    
    // MediaPipe Hands关键点索引：
    // 食指：8(指尖), 7, 6, 5
    // 中指：12(指尖), 11, 10, 9
    // 无名指：16(指尖), 15, 14, 13
    // 小指：20(指尖), 19, 18, 17
    
    // 检测四个手指是否都弯曲（指尖的y坐标大于中间关节的y坐标）
    const fingers = [
        { tip: 8, pip: 6 },   // 食指
        { tip: 12, pip: 10 }, // 中指
        { tip: 16, pip: 14 }, // 无名指
        { tip: 20, pip: 18 }  // 小指
    ];
    
    let bentFingers = 0;
    fingers.forEach(finger => {
        const tipY = landmarks[finger.tip].y;
        const pipY = landmarks[finger.pip].y;
        // 如果指尖y坐标大于中间关节y坐标，说明手指弯曲
        if (tipY > pipY) {
            bentFingers++;
        }
    });
    
    // 如果至少3个手指弯曲，认为是握拳
    return bentFingers >= 3;
}


// ==================== 游戏逻辑部分 ====================

function createGameElements() {
    // 滑动轨道设计
    const trackWidth = GAME_WIDTH * 0.8; // 轨道宽度占屏幕80%
    const trackHeight = 100;
    const startX = (GAME_WIDTH - trackWidth) / 2;
    const centerY = GAME_HEIGHT * 0.75; // 放在屏幕中下方
    
    const sliderSize = 120; // 滑块大小
    
    slideGame.track = {
        x: startX,
        y: centerY - trackHeight / 2,
        width: trackWidth,
        height: trackHeight
    };
    
    slideGame.slider = {
        x: startX, // 初始位置在轨道最左侧
        y: centerY - sliderSize / 2, // 垂直居中于轨道
        width: sliderSize,
        height: sliderSize,
        currentX: startX // 实际显示的X坐标
    };
    
    slideGame.isCompleted = false;
    
    // 更新进度显示 (对于这个新玩法，这里可以显示解锁状态)
    document.getElementById('completed-count').textContent = "0";
    document.getElementById('total-count').textContent = "1";
}

function drawSliderGame(ctx) {
    const { track, slider } = slideGame;
    
    // 1. 绘制轨道背景
    ctx.save();
    // 轨道底色
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.beginPath();
    ctx.roundRect(track.x, track.y, track.width, track.height, track.height / 2);
    ctx.fill();
    
    // 轨道边框
    ctx.strokeStyle = 'rgba(78, 242, 255, 0.3)';
    ctx.lineWidth = 2;
    ctx.stroke();
    
    // 轨道内的文字提示
    if (!slideGame.isCompleted) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.font = '24px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        // 简单的闪烁效果
        const alpha = 0.5 + Math.sin(Date.now() / 500) * 0.3;
        ctx.globalAlpha = alpha;
        ctx.fillText('向右滑动解锁 >>>', track.x + track.width / 2 + 40, track.y + track.height / 2);
        ctx.globalAlpha = 1;
    }
    ctx.restore();
    
    // 2. 绘制滑块 (Ernie图标)
    ctx.save();
    const sliderX = slider.currentX;
    const sliderY = slider.y;
    
    // 绘制图标背景光晕
    ctx.shadowColor = '#4ef2ff';
    ctx.shadowBlur = isDragging ? 30 : 15;
    
    // 如果图片已加载，绘制图片
    if (ernieImg.complete && ernieImg.naturalWidth > 0) {
        // 圆形裁剪
        ctx.beginPath();
        ctx.arc(sliderX + slider.width/2, sliderY + slider.height/2, slider.width/2, 0, Math.PI*2);
        ctx.closePath();
        ctx.clip();
        
        ctx.drawImage(ernieImg, sliderX, sliderY, slider.width, slider.height);
    } else {
        // 后备：绘制圆形
        ctx.fillStyle = '#4ef2ff';
        ctx.beginPath();
        ctx.arc(sliderX + slider.width/2, sliderY + slider.height/2, slider.width/2, 0, Math.PI*2);
        ctx.fill();
    }
    
    ctx.restore();
    
    // 3. 绘制滑块边框 (交互反馈)
    ctx.save();
    ctx.beginPath();
    ctx.arc(sliderX + slider.width/2, sliderY + slider.height/2, slider.width/2, 0, Math.PI*2);
    if (isDragging) {
        ctx.strokeStyle = '#FFD700'; // 拖拽时金色
        ctx.lineWidth = 4;
    } else {
        ctx.strokeStyle = 'rgba(78, 242, 255, 0.8)'; // 平时青色
        ctx.lineWidth = 2;
    }
    ctx.stroke();
    ctx.restore();
}

function gameLoop() {
    // 清除画布
    gameCtx.clearRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    
    // 绘制游戏元素
    drawSliderGame(gameCtx);
    
    // 手势逻辑处理
    if (slideGame.isCompleted) {
        // 稍微延迟后不再处理手势，或者显示完成状态
        return; // 已经完成，不需要继续循环逻辑，但可能需要继续渲染（如果没跳转）
    }
    
    // 检测是否握拳
    const isFist = handLandmarks ? detectFist(handLandmarks) : false;
    
    // 如果握拳，强制停止拖动（可选逻辑，有些用户喜欢握拳拖动）
    // 这里保留原逻辑：如果握拳且正在拖动，释放。
    // 但对于"黏住"的体验，握拳可能更像"抓紧"，所以也许不该松开？
    // 用户说"黏住"，通常指手指放在上面。为了体验流畅，我们不仅允许食指，也允许握拳（抓取）。
    // 所以这里注释掉握拳打断逻辑，或者改为：握拳是抓取的一种方式。
    
    /* 
    if (isFist && isDragging) {
        isDragging = false; 
    }
    */
   
    // 处理手势交互
    if (indexFingerTip) {
        // 绘制食指位置（绿色发光）
        gameCtx.save();
        gameCtx.shadowColor = '#00FF00';
        gameCtx.shadowBlur = 25;
        gameCtx.beginPath();
        gameCtx.arc(indexFingerTip.x, indexFingerTip.y, 15, 0, Math.PI * 2);
        gameCtx.fillStyle = isDragging ? 'rgba(255, 215, 0, 0.6)' : 'rgba(0, 255, 0, 0.6)'; // 拖拽变金
        gameCtx.fill();
        gameCtx.strokeStyle = isDragging ? '#FFD700' : '#00FF00';
        gameCtx.lineWidth = 3;
        gameCtx.stroke();
        gameCtx.restore();
        
        const { slider, track } = slideGame;
        
        // 检查手指是否在滑块范围内
        // 计算手指中心到滑块中心的距离
        const sliderCenterX = slider.currentX + slider.width / 2;
        const sliderCenterY = slider.y + slider.height / 2;
        const dist = Math.sqrt(Math.pow(indexFingerTip.x - sliderCenterX, 2) + Math.pow(indexFingerTip.y - sliderCenterY, 2));
        
        // 状态转换
        if (!isDragging) {
            if (dist < SNAP_DISTANCE) {
                isDragging = true;
                // 震动反馈或视觉反馈
            }
        } else {
            // 正在拖动
            // 1. 如果手指距离滑块太远，断开连接
            if (dist > SNAP_DISTANCE * 2.5) { // 允许稍微远一点，避免操作中断
                isDragging = false;
                // 弹回动画逻辑可以在这里加，这里简单处理：下一帧自动回到currentX
            } else {
                // 2. 更新滑块位置 (X轴跟随，限制范围)
                let newX = indexFingerTip.x - slider.width / 2;
                
                // 限制在轨道范围内
                const minX = track.x;
                const maxX = track.x + track.width - slider.width;
                
                newX = Math.max(minX, Math.min(newX, maxX));
                
                slider.currentX = newX;
                
                // 3. 检查解锁条件
                const progress = (slider.currentX - minX) / (maxX - minX);
                if (progress > slideGame.unlockThreshold) {
                    handleUnlockSuccess();
                }
            }
        }
    } else {
        // 手势丢失，停止拖动
        isDragging = false;
    }
    
    // 如果未在拖动，滑块自动回弹到左侧
    if (!isDragging && !slideGame.isCompleted) {
        const targetX = slideGame.track.x;
        if (slideGame.slider.currentX > targetX) {
            slideGame.slider.currentX -= (slideGame.slider.currentX - targetX) * 0.2; // 缓动回弹
            if (Math.abs(slideGame.slider.currentX - targetX) < 1) {
                slideGame.slider.currentX = targetX;
            }
        }
    }
    
    requestAnimationFrame(gameLoop);
}

function handleUnlockSuccess() {
    if (slideGame.isCompleted) return;
    slideGame.isCompleted = true;
    isDragging = false;
    
    // 吸附到最右侧
    const { track, slider } = slideGame;
    slider.currentX = track.x + track.width - slider.width;
    
    // 更新计数
    document.getElementById('completed-count').textContent = "1";
    
    // 播放特效
    createCelebrationParticles();
    showSuccessMessage();
}

// 放置成功的粒子效果 (保留旧函数名兼容，或根据需要修改)
function createPlacementEffect(x, y, color) {
   // ... 旧逻辑，暂时不用
}

function showSuccessMessage() {
    // 显示成功消息
    const message = document.createElement('div');
    message.className = 'success-message';
    message.innerHTML = '🎉<br>解锁成功！<br>开启AI之旅！<br>🎊';
    document.body.appendChild(message);
    
    setTimeout(() => {
        message.remove();
        // 跳转到任务地图页面
        window.location.href = 'task.html';
    }, 3000);
}

// 创建庆祝粒子效果
function createCelebrationParticles() {
    const colors = [
        'rgba(100, 255, 218, 0.9)',
        'rgba(255, 100, 255, 0.9)',
        'rgba(255, 255, 100, 0.9)',
        'rgba(100, 200, 255, 0.9)',
        'rgba(255, 150, 100, 0.9)',
        '#FFFFFF'
    ];
    
    // 创建大量粒子
    for (let i = 0; i < 100; i++) {
        setTimeout(() => {
            const particle = document.createElement('div');
            particle.className = 'confetti';
            particle.style.left = Math.random() * window.innerWidth + 'px';
            particle.style.top = '-20px';
            particle.style.background = colors[Math.floor(Math.random() * colors.length)];
            particle.style.width = (Math.random() * 10 + 5) + 'px';
            particle.style.height = (Math.random() * 10 + 5) + 'px';
            particle.style.animationDuration = (Math.random() * 2 + 2) + 's';
            particle.style.animationDelay = '0s';
            
            document.body.appendChild(particle);
            
            setTimeout(() => particle.remove(), 4000);
        }, i * 30);
    }
}

// 在页面加载时添加动画类
document.addEventListener('DOMContentLoaded', () => {
    const overlay = document.querySelector('.ui-overlay');
    if (overlay) {
        overlay.style.opacity = '0';
        overlay.style.animation = 'fadeInUp 0.8s ease-out 0.5s forwards';
    }
});

// ==================== AI可视化部分 ====================
// (这部分代码保持不变，确保第二关正常工作)

let activationChart;
let lossChart;

function initializeAIVisualization() {
    createActivationChart();
    createLossChart();
    drawNeuralNetwork();
    updateNeuralNetwork();
}

function createActivationChart() {
    const ctx = document.getElementById('activation-chart').getContext('2d');
    
    const x = [];
    const sigmoid = [];
    for (let i = -5; i <= 5; i += 0.1) {
        x.push(i);
        sigmoid.push(1 / (1 + Math.exp(-i)));
    }
    
    activationChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: x,
            datasets: [{
                label: 'Sigmoid',
                data: sigmoid,
                borderColor: '#667eea',
                backgroundColor: 'rgba(102, 126, 234, 0.1)',
                borderWidth: 3,
                pointRadius: 0,
                tension: 0.4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    display: true,
                    labels: {
                        font: { size: 14 }
                    }
                },
                title: {
                    display: false
                }
            },
            scales: {
                x: {
                    title: {
                        display: true,
                        text: '输入 (x)',
                        font: { size: 14 }
                    }
                },
                y: {
                    title: {
                        display: true,
                        text: '输出 σ(x)',
                        font: { size: 14 }
                    }
                }
            }
        }
    });
}

function updateActivationChart() {
    const selectedFunction = document.querySelector('input[name="function"]:checked').value;
    
    const x = [];
    const y = [];
    
    for (let i = -5; i <= 5; i += 0.1) {
        x.push(i);
        
        if (selectedFunction === 'sigmoid') {
            y.push(1 / (1 + Math.exp(-i)));
        } else if (selectedFunction === 'relu') {
            y.push(Math.max(0, i));
        } else if (selectedFunction === 'tanh') {
            y.push(Math.tanh(i));
        }
    }
    
    activationChart.data.labels = x;
    activationChart.data.datasets[0].data = y;
    activationChart.data.datasets[0].label = selectedFunction.toUpperCase();
    activationChart.update();
}

function createLossChart() {
    const ctx = document.getElementById('loss-chart').getContext('2d');
    
    // 模拟训练过程的损失下降
    const epochs = [];
    const loss = [];
    
    for (let i = 0; i <= 100; i++) {
        epochs.push(i);
        loss.push(2 * Math.exp(-i / 20) + 0.1 + Math.random() * 0.1);
    }
    
    lossChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: epochs,
            datasets: [{
                label: '训练损失',
                data: loss,
                borderColor: '#f5576c',
                backgroundColor: 'rgba(245, 87, 108, 0.1)',
                borderWidth: 2,
                pointRadius: 0,
                tension: 0.4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    display: true,
                    labels: {
                        font: { size: 14 }
                    }
                },
                title: {
                    display: false
                }
            },
            scales: {
                x: {
                    title: {
                        display: true,
                        text: '训练轮数 (Epoch)',
                        font: { size: 14 }
                    }
                },
                y: {
                    title: {
                        display: true,
                        text: '损失值 (Loss)',
                        font: { size: 14 }
                    },
                    beginAtZero: true
                }
            }
        }
    });
}

function drawNeuralNetwork() {
    const canvas = document.getElementById('neural-network');
    const ctx = canvas.getContext('2d');
    
    const width = canvas.width;
    const height = canvas.height;
    
    ctx.clearRect(0, 0, width, height);
    
    // 定义神经网络结构
    const inputLayer = [
        { x: 100, y: 100, label: 'x₁' },
        { x: 100, y: 200, label: 'x₂' },
        { x: 100, y: 300, label: 'x₃' }
    ];
    
    const outputLayer = [
        { x: width - 100, y: 200, label: 'y' }
    ];
    
    // 绘制连接线和权重
    const weights = [0.6, -0.3, 0.8];
    inputLayer.forEach((input, i) => {
        outputLayer.forEach(output => {
            // 连接线
            ctx.strokeStyle = weights[i] > 0 ? '#4ECDC4' : '#FF6B6B';
            ctx.lineWidth = Math.abs(weights[i]) * 5;
            ctx.beginPath();
            ctx.moveTo(input.x + 25, input.y);
            ctx.lineTo(output.x - 25, output.y);
            ctx.stroke();
            
            // 权重标签
            const midX = (input.x + output.x) / 2;
            const midY = (input.y + output.y) / 2;
            ctx.fillStyle = '#333';
            ctx.font = 'bold 14px Arial';
            ctx.textAlign = 'center';
            ctx.fillText(`w${i + 1}=${weights[i].toFixed(1)}`, midX, midY - 10);
        });
    });
    
    // 绘制输入层神经元
    inputLayer.forEach(neuron => {
        ctx.beginPath();
        ctx.arc(neuron.x, neuron.y, 25, 0, Math.PI * 2);
        ctx.fillStyle = '#667eea';
        ctx.fill();
        ctx.strokeStyle = '#333';
        ctx.lineWidth = 2;
        ctx.stroke();
        
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 16px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(neuron.label, neuron.x, neuron.y);
        
        // 标签
        ctx.fillStyle = '#333';
        ctx.textAlign = 'right';
        ctx.fillText('输入', neuron.x - 40, neuron.y);
    });
    
    // 绘制输出层神经元
    outputLayer.forEach(neuron => {
        ctx.beginPath();
        ctx.arc(neuron.x, neuron.y, 30, 0, Math.PI * 2);
        ctx.fillStyle = '#764ba2';
        ctx.fill();
        ctx.strokeStyle = '#333';
        ctx.lineWidth = 2;
        ctx.stroke();
        
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 18px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(neuron.label, neuron.x, neuron.y);
        
        // 标签
        ctx.fillStyle = '#333';
        ctx.textAlign = 'left';
        ctx.fillText('输出', neuron.x + 45, neuron.y);
    });
    
    // 绘制偏置
    ctx.fillStyle = '#333';
    ctx.font = 'bold 14px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('偏置 b = 0.5', width / 2, height - 30);
}

function updateNeuralNetwork() {
    const x1 = parseFloat(document.getElementById('x1').value);
    const x2 = parseFloat(document.getElementById('x2').value);
    const x3 = parseFloat(document.getElementById('x3').value);
    
    // 权重
    const w1 = 0.6;
    const w2 = -0.3;
    const w3 = 0.8;
    const b = 0.5;
    
    // 计算输出
    const z = w1 * x1 + w2 * x2 + w3 * x3 + b;
    const output = 1 / (1 + Math.exp(-z)); // Sigmoid
    
    document.getElementById('output-value').textContent = output.toFixed(4);
    
    // 更新公式显示
    const formula = `y = σ(${w1}×${x1.toFixed(1)} + ${w2}×${x2.toFixed(1)} + ${w3}×${x3.toFixed(1)} + ${b})`;
    document.getElementById('formula').textContent = formula;
}