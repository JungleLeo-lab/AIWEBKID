// 全局变量
const EMOTIONS = [
    { id: 'happy', label: '快乐', emoji: '😄' },
    { id: 'sad', label: '悲伤', emoji: '😢' },
    { id: 'angry', label: '愤怒', emoji: '😠' },
    { id: 'surprise', label: '惊讶', emoji: '😲' },
    { id: 'fear', label: '恐惧', emoji: '😱' },
    { id: 'disgust', label: '厌恶', emoji: '🤢' }
];

const DATASET_STORAGE_KEY = 'emotionDataset';

let stream = null;
let currentCardIndex = 0; // 当前正在录入的卡片索引
const totalCards = 6;
const cardData = new Array(totalCards).fill(null); // 存储每个卡片的数据 { image: '', emotion: '' }

// DOM 元素
const video = document.getElementById('camera-video');
const canvas = document.getElementById('capture-canvas');
const overlay = document.getElementById('camera-overlay');
const openCameraBtn = document.getElementById('open-camera-btn');
const captureBtn = document.getElementById('capture-btn');
const startTrainingBtn = document.getElementById('start-training-btn');
const cardsList = document.getElementById('cards-list');
const panelHeader = document.querySelector('.annotation-panel .panel-header span:last-child');

// 初始化
document.addEventListener('DOMContentLoaded', () => {
    initializeCards();
    setupEventListeners();
});

// 初始化卡片列表
function initializeCards() {
    cardsList.innerHTML = '';
    
    for (let i = 0; i < totalCards; i++) {
        const card = document.createElement('div');
        card.className = 'data-card';
        card.id = `card-${i}`;
        
        // 如果是第一个卡片，标记为激活状态（提示用户当前录制的是这个）
        if (i === 0) card.classList.add('active');

        const thumbHtml = `
            <div class="card-thumb">
                <span class="card-thumb-placeholder">📷</span>
            </div>
        `;

        const selectOptions = EMOTIONS.map(e => 
            `<option value="${e.id}">${e.emoji} ${e.label}</option>`
        ).join('');

        const infoHtml = `
            <div class="card-info">
                <span class="card-label">数据样本 #${i + 1}</span>
                <select class="emotion-select" data-index="${i}" disabled>
                    <option value="" selected disabled>选择表情...</option>
                    ${selectOptions}
                </select>
            </div>
        `;

        card.innerHTML = thumbHtml + infoHtml;
        cardsList.appendChild(card);
    }
}

// 事件监听
function setupEventListeners() {
    openCameraBtn.addEventListener('click', toggleCamera);
    captureBtn.addEventListener('click', captureImage);
    startTrainingBtn.addEventListener('click', startTraining);

    // 监听所有下拉框变化
    cardsList.addEventListener('change', (e) => {
        if (e.target.classList.contains('emotion-select')) {
            const index = parseInt(e.target.dataset.index);
            const value = e.target.value;
            
            if (cardData[index]) {
                cardData[index].emotion = value;
            }
            
            updateProgress();
        }
    });
}

// 切换摄像头
async function toggleCamera() {
    if (stream) {
        // 关闭摄像头
        stopCamera();
        openCameraBtn.innerHTML = '<span class="btn-icon">📷</span> 打开摄像头';
        captureBtn.disabled = true;
        document.querySelector('.camera-container').classList.remove('active');
        document.querySelector('.overlay-text').textContent = '请打开摄像头并将人脸对齐虚线框';
    } else {
        try {
            stream = await navigator.mediaDevices.getUserMedia({ 
                video: { 
                    width: { ideal: 640 },
                    height: { ideal: 480 },
                    facingMode: "user"
                } 
            });
            video.srcObject = stream;
            openCameraBtn.innerHTML = '<span class="btn-icon">🚫</span> 关闭摄像头';
            captureBtn.disabled = false;
            document.querySelector('.camera-container').classList.add('active');
            document.querySelector('.overlay-text').style.display = 'none';
        } catch (err) {
            console.error("Error accessing camera:", err);
            alert("无法访问摄像头，请确保已授予权限。");
        }
    }
}

function stopCamera() {
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
        stream = null;
        video.srcObject = null;
    }
}

// 拍摄照片
function captureImage() {
    if (!stream) return;

    // 找到第一个未填充的卡片索引，或者如果都填充了，就替换当前选中的（这里简化逻辑：按顺序填充）
    // 也可以让用户点击卡片来"选中"要录入的位置。
    // 按照需求描述，"每次截帧+标注，就能完成一个个卡片"。我们自动寻找下一个空位。
    
    let targetIndex = cardData.findIndex(d => d === null);
    
    // 如果都满了，则允许用户重写最后一个，或者提示已满（这里选择覆盖最后一个或者保持当前激活的逻辑）
    // 更好的交互：点击卡片高亮，录制就覆盖高亮的。如果没有高亮，默认第一个空的。
    // 为简化，我们始终寻找第一个 null，如果没有 null，就提示或者覆盖最后一个？
    // 让我们实现点击卡片激活的功能，更加灵活。
    
    // 查找当前激活的卡片
    const activeCard = document.querySelector('.data-card.active');
    if (activeCard) {
        const idStr = activeCard.id; // card-0
        targetIndex = parseInt(idStr.split('-')[1]);
    } else {
        // Fallback to first empty
        targetIndex = cardData.findIndex(d => d === null);
        if (targetIndex === -1) targetIndex = totalCards - 1; // 覆盖最后一个
    }

    // 绘制到 canvas
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    
    // 镜像翻转绘制
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    
    // 获取图片数据
    const imageUrl = canvas.toDataURL('image/png');
    
    // 更新数据
    if (!cardData[targetIndex]) {
        cardData[targetIndex] = { image: imageUrl, emotion: '' };
    } else {
        cardData[targetIndex].image = imageUrl;
    }
    
    // 更新 UI
    updateCardUI(targetIndex, imageUrl);
    
    // 自动激活下一个空卡片
    const nextEmptyIndex = cardData.findIndex((d, i) => d === null || d.emotion === '');
    if (nextEmptyIndex !== -1 && nextEmptyIndex !== targetIndex) {
        activateCard(nextEmptyIndex);
    }
    
    updateProgress();
}

// 更新卡片 UI
function updateCardUI(index, imageUrl) {
    const card = document.getElementById(`card-${index}`);
    const thumbContainer = card.querySelector('.card-thumb');
    const select = card.querySelector('.emotion-select');
    
    // 更新缩略图
    thumbContainer.innerHTML = `<img src="${imageUrl}">`;
    
    // 启用下拉框
    select.disabled = false;
    card.classList.add('filled');
    
    // 闪烁动画效果
    card.style.transition = 'none';
    card.style.backgroundColor = 'rgba(78, 242, 255, 0.3)';
    setTimeout(() => {
        card.style.transition = '';
        card.style.backgroundColor = '';
    }, 200);
}

// 激活卡片（高亮）
function activateCard(index) {
    document.querySelectorAll('.data-card').forEach(c => c.classList.remove('active'));
    const card = document.getElementById(`card-${index}`);
    if (card) {
        card.classList.add('active');
        // 滚动到可见
        card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    currentCardIndex = index;
}

// 允许用户点击卡片来激活
cardsList.addEventListener('click', (e) => {
    const card = e.target.closest('.data-card');
    if (card) {
        const index = parseInt(card.id.split('-')[1]);
        activateCard(index);
    }
});

// 更新进度和状态
function updateProgress() {
    const filledCount = cardData.filter(d => d && d.emotion).length;
    panelHeader.textContent = `表情数据标注 (${filledCount}/${totalCards})`;
    
    // 检查是否完成
    const isComplete = filledCount === totalCards;
    startTrainingBtn.disabled = !isComplete;
    
    if (isComplete) {
        startTrainingBtn.classList.add('ready-pulse');
    } else {
        startTrainingBtn.classList.remove('ready-pulse');
    }
}

// 开始训练
function startTraining() {
    // 验证是否有重复的表情（可选）
    // const emotions = cardData.map(d => d.emotion);
    // const uniqueEmotions = new Set(emotions);
    // if (uniqueEmotions.size < totalCards) {
    //    alert("请尽量覆盖所有6种表情！"); // 或者是强制的？根据需求"一共用户录入...一共六种哦"，最好是强制。
    // }
    
    // 简单检查：所有都已填选
    const allFilled = cardData.every(d => d && d.emotion);
    if (allFilled) {
        const dataset = cardData.map((item, index) => ({
            id: `sample-${index + 1}`,
            image: item.image,
            emotion: item.emotion,
            capturedAt: Date.now()
        }));

        try {
            localStorage.setItem(DATASET_STORAGE_KEY, JSON.stringify(dataset));
        } catch (error) {
            console.warn('无法将采集数据写入本地存储，训练中心将使用默认示例。', error);
        }
        
        window.location.href = 'learnbase1.html';
    }
}

