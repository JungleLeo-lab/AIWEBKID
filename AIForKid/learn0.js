// 全局变量
let cards = [];
let placedCards = { cat: [], dog: [] };

// 初始化
document.addEventListener('DOMContentLoaded', () => {
    initializeCards();
    initializeDragDrop();
    setupEventListeners();
});

// 初始化图片卡片
function initializeCards() {
    const container = document.getElementById('cards-container');
    container.innerHTML = '';
    
    // 生成16张卡片（8猫8狗）
    const cardData = [];
    
    for (let i = 0; i < 8; i++) {
        cardData.push({ type: 'cat', emoji: '🐱', color: '#4a9fff' });
        cardData.push({ type: 'dog', emoji: '🐶', color: '#ff8c42' });
    }
    
    // 随机打乱
    cardData.sort(() => Math.random() - 0.5);
    
    cardData.forEach((data, index) => {
        const card = createCard(data, index);
        
        // 为每张卡片设置交错延迟，使它们逐个出现 (加快速度)
        card.element.style.opacity = '0';
        card.element.style.animation = `fadeInScale 0.4s ease-out forwards ${0.5 + index * 0.03}s`;
        
        cards.push(card);
        container.appendChild(card.element);
    });
}

// 创建卡片元素
function createCard(data, index) {
    const card = document.createElement('div');
    card.className = 'image-card';
    card.draggable = true;
    card.dataset.type = data.type;
    card.dataset.index = index;
    
    // 创建图片占位符（使用emoji和颜色）
    const img = document.createElement('div');
    img.style.width = '100%';
    img.style.height = '100%';
    img.style.display = 'flex';
    img.style.alignItems = 'center';
    img.style.justifyContent = 'center';
    img.style.fontSize = '48px';
    img.style.background = `linear-gradient(135deg, ${data.color}22, ${data.color}44)`;
    img.style.borderRadius = '10px';
    img.textContent = data.emoji;
    
    // 不添加标签，让用户自己判断
    
    card.appendChild(img);
    
    return {
        element: card,
        type: data.type,
        index: index,
        placed: false
    };
}

// 初始化拖拽功能
function initializeDragDrop() {
    const cards = document.querySelectorAll('.image-card');
    const zones = document.querySelectorAll('.category-zone');
    
    cards.forEach(card => {
        card.addEventListener('dragstart', handleDragStart);
        card.addEventListener('dragend', handleDragEnd);
    });
    
    zones.forEach(zone => {
        zone.addEventListener('dragover', handleDragOver);
        zone.addEventListener('drop', handleDrop);
        zone.addEventListener('dragleave', handleDragLeave);
    });
}

function handleDragStart(e) {
    if (e.target.classList.contains('placed')) {
        e.preventDefault();
        return;
    }
    e.target.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/html', e.target.outerHTML);
    e.dataTransfer.setData('card-type', e.target.dataset.type);
    e.dataTransfer.setData('card-index', e.target.dataset.index);
}

function handleDragEnd(e) {
    e.target.classList.remove('dragging');
}

function handleDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    e.currentTarget.classList.add('drag-over');
}

function handleDragLeave(e) {
    e.currentTarget.classList.remove('drag-over');
}

function handleDrop(e) {
    e.preventDefault();
    e.currentTarget.classList.remove('drag-over');
    
    const cardType = e.dataTransfer.getData('card-type');
    const cardIndex = parseInt(e.dataTransfer.getData('card-index'));
    const targetZone = e.currentTarget;
    const zoneCategory = targetZone.dataset.category;
    
    // 允许任何卡片放到任何区域（允许错误分类）
    
    // 找到对应的卡片
    const card = cards.find(c => c.index === cardIndex && !c.placed);
    if (!card) return;
    
    // 标记为已放置
    card.placed = true;
    card.element.classList.add('placed');
    
    // 记录实际分类（可能正确也可能错误）
    card.actualCategory = zoneCategory;
    card.isCorrect = (cardType === zoneCategory);
    
    // 添加到对应区域
    const zoneContent = targetZone.querySelector('.zone-content');
    const clonedCard = card.element.cloneNode(true);
    clonedCard.classList.remove('dragging', 'placed'); // 移除不需要的类
    clonedCard.draggable = false;
    clonedCard.style.width = '60px';
    clonedCard.style.height = '60px';
    clonedCard.style.cursor = 'default';
    
    // 移除可能的行内样式动画，避免影响 popIn
    clonedCard.style.animation = '';
    clonedCard.style.opacity = '1';
    
    if (clonedCard.firstChild) {
        clonedCard.firstChild.style.fontSize = '32px';
    }
    zoneContent.appendChild(clonedCard);
    
    // 更新计数
    placedCards[zoneCategory].push(card);
    updateCounts();
    
    // 检查是否可以开始训练
    checkTrainingReady();
}

function updateCounts() {
    updateZoneCount('cat-count', placedCards.cat.length);
    updateZoneCount('dog-count', placedCards.dog.length);
}

function updateZoneCount(id, count) {
    const el = document.getElementById(id);
    if (el.textContent != count) {
        el.textContent = count;
        el.classList.add('updated');
        setTimeout(() => el.classList.remove('updated'), 200);
    }
}

function checkTrainingReady() {
    const totalPlaced = placedCards.cat.length + placedCards.dog.length;
    const startBtn = document.getElementById('start-training-btn');
    
    if (totalPlaced === 16) {
        startBtn.disabled = false;
        startBtn.style.opacity = '1';
        startBtn.classList.add('ready-pulse');
    } else {
        startBtn.disabled = true;
        startBtn.style.opacity = '0.5';
        startBtn.classList.remove('ready-pulse');
    }
}

// 事件监听
function setupEventListeners() {
    document.getElementById('start-training-btn').addEventListener('click', startTraining);
    document.getElementById('reset-btn').addEventListener('click', resetTraining);
}

// 开始训练 (现在直接跳转)
function startTraining() {
    // 简单的正确性检查，可选
    let correctCount = 0;
    cards.forEach(card => {
        if (card.placed && card.isCorrect) {
            correctCount++;
        }
    });
    
    // 跳转到 learnbase.html
    window.location.href = 'learnbase.html';
}

// 重置训练
function resetTraining() {
    // 显示分类区域和按钮
    document.querySelector('.classification-area').style.display = 'grid';
    document.querySelector('.cards-area').style.display = 'block';
    document.getElementById('control-section').style.display = 'flex';
    
    // 重置卡片
    cards.forEach(card => {
        card.placed = false;
        card.element.classList.remove('placed');
        card.actualCategory = null;
        card.isCorrect = null;
    });
    
    placedCards = { cat: [], dog: [] };
    updateCounts();
    checkTrainingReady();
    
    // 清空分类区域
    document.getElementById('cat-content').innerHTML = '';
    document.getElementById('dog-content').innerHTML = '';
}
