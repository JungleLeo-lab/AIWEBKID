// 全局变量
const state = {
    currentType: 'bike', // 当前选中的标注类别: bike, car, ship
    isDrawing: false,
    startX: 0,
    startY: 0,
    currentBox: null,
    
    // 多图片管理
    currentIndex: 0,
    totalScenes: 5,
    scenes: [], // 存储每个场景的数据：{ targets: [], annotations: [], imageData: null }
    
    dataset: [] // 最终导出的数据
};

const DATASET_STORAGE_KEY = 'bikeDetectionDataset_v2';

const CONFIG = {
    types: {
        bike: { emoji: '🚲', label: '自行车', color: '#4ef2ff' },
        car: { emoji: '🚗', label: '汽车', color: '#ff8c42' },
        ship: { emoji: '🚢', label: '船舶', color: '#a38cff' }
    },
    targetCount: 15 // 每个场景的目标数量
};

// 初始化
document.addEventListener('DOMContentLoaded', () => {
    initializeScenes();
    initializeTools();
    initializeCanvas();
    setupEventListeners();
    
    // 渲染第一张
    renderScene(0);
});

// 初始化所有场景数据
function initializeScenes() {
    state.scenes = [];
    const container = document.getElementById('canvas-wrapper');
    // 如果容器还没渲染好，可能宽高为0，这就麻烦了。
    // 假设页面加载时已有宽高。如果没有，给个默认值。
    const width = container.clientWidth || 800;
    const height = container.clientHeight || 500;
    const padding = 50;

    const types = ['bike', 'car', 'ship'];

    for (let s = 0; s < state.totalScenes; s++) {
        const sceneTargets = [];
        // 生成目标
        for (let i = 0; i < CONFIG.targetCount; i++) {
            const typeKey = types[Math.floor(Math.random() * types.length)];
            const typeConfig = CONFIG.types[typeKey];
            
            // 使用归一化坐标 (0.1 ~ 0.9) 避免太靠边
            const x = 0.1 + Math.random() * 0.8;
            const y = 0.1 + Math.random() * 0.8;
            const size = 30 + Math.random() * 20;
            
            sceneTargets.push({
                id: i,
                type: typeKey,
                x: x, 
                y: y,
                size: size,
                emoji: typeConfig.emoji
            });
        }
        
        state.scenes.push({
            id: s,
            targets: sceneTargets,
            annotations: [], 
            imageData: null
        });
    }
}

// 渲染指定场景
function renderScene(index) {
    state.currentIndex = index;
    const scene = state.scenes[index];
    const container = document.getElementById('canvas-wrapper');
    // 获取当前实际宽高
    const width = container.clientWidth;
    const height = container.clientHeight;
    
    // 清空画布
    container.innerHTML = '';
    
    // 1. 渲染目标 (背景)
    scene.targets.forEach(target => {
        const el = document.createElement('div');
        el.className = 'target-item';
        el.textContent = target.emoji;
        el.style.left = `${target.x * width}px`;
        el.style.top = `${target.y * height}px`;
        el.style.fontSize = `${target.size}px`;
        el.style.transform = 'translate(-50%, -50%)';
        container.appendChild(el);
    });
    
    // 2. 渲染已有标注 (annotations)
    scene.annotations.forEach(anno => {
        const box = document.createElement('div');
        box.className = `bbox bbox-${anno.type}`;
        
        // 转换回像素
        const left = anno.x * width;
        const top = anno.y * height;
        const w = anno.w * width;
        const h = anno.h * height;
        
        box.style.left = `${left}px`;
        box.style.top = `${top}px`;
        box.style.width = `${w}px`;
        box.style.height = `${h}px`;
        box.dataset.type = anno.type;
        
        // 标签
        const label = document.createElement('div');
        label.className = 'bbox-label';
        label.textContent = CONFIG.types[anno.type].label;
        box.appendChild(label);
        
        // 删除按钮
        addDeleteButton(box);
        
        container.appendChild(box);
    });
    
    updateUI();
}

function updateUI() {
    // 进度显示
    document.getElementById('progress-display').textContent = `${state.currentIndex + 1} / ${state.totalScenes}`;
    
    // 框数显示
    const count = document.querySelectorAll('.bbox').length;
    document.getElementById('count-display').textContent = count;
    
    // 按钮状态
    const prevBtn = document.getElementById('prev-image-btn');
    const nextBtn = document.getElementById('next-image-btn');
    const trainBtn = document.getElementById('start-training-btn');
    
    prevBtn.disabled = state.currentIndex === 0;
    prevBtn.style.opacity = state.currentIndex === 0 ? '0.5' : '1';
    
    if (state.currentIndex === state.totalScenes - 1) {
        nextBtn.innerHTML = '<span class="btn-icon">🏁</span> 完成标注';
        // 如果是最后一张，且所有图片都有标注（或当前有标注），则允许训练？
        // 这里逻辑简化：nextBtn 在最后一张变成“完成”，点击后触发 startTraining
    } else {
        nextBtn.innerHTML = '<span class="btn-icon">➡️</span> 下一张';
    }
    
    // 检查是否所有场景都已标注（至少标了一个）
    // 或者简单点：只要有数据就可以训练
    const totalAnnotations = state.scenes.reduce((acc, s) => acc + s.annotations.length, 0) + count; // 加上当前的
    
    // trainBtn.disabled = totalAnnotations === 0;
    // trainBtn.style.opacity = totalAnnotations === 0 ? '0.5' : '1';
    
    // 让 "完成标注并训练" 按钮始终可用（只要有数据），或者只在最后显示？
    // 既然 Next 按钮在最后一张变成了“完成”，那 start-training-btn 这个大按钮其实可以作为“提前结束”或者“提交”用。
    // 为了避免困惑，我们可以让 start-training-btn 在任何时候都能点（只要有数据），或者干脆隐藏它，集成到流中。
    // 保持原样吧。
}

// 初始化工具栏
function initializeTools() {
    const buttons = document.querySelectorAll('.tool-btn');
    buttons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            buttons.forEach(b => b.classList.remove('active'));
            const target = e.currentTarget;
            target.classList.add('active');
            state.currentType = target.dataset.type;
        });
    });
}

// 初始化画布交互
function initializeCanvas() {
    const canvas = document.getElementById('canvas-wrapper');
    canvas.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
}

function handleMouseDown(e) {
    if (!e.target.closest('#canvas-wrapper')) return;
    if (e.target.classList.contains('delete-btn')) return;
    
    const canvas = document.getElementById('canvas-wrapper');
    const rect = canvas.getBoundingClientRect();
    
    state.isDrawing = true;
    state.startX = e.clientX - rect.left;
    state.startY = e.clientY - rect.top;
    
    const box = document.createElement('div');
    box.className = `bbox bbox-${state.currentType}`;
    box.style.left = `${state.startX}px`;
    box.style.top = `${state.startY}px`;
    box.style.width = '0px';
    box.style.height = '0px';
    box.dataset.type = state.currentType;
    
    const label = document.createElement('div');
    label.className = 'bbox-label';
    label.textContent = CONFIG.types[state.currentType].label;
    box.appendChild(label);
    
    canvas.appendChild(box);
    state.currentBox = box;
}

function handleMouseMove(e) {
    if (!state.isDrawing || !state.currentBox) return;
    
    const canvas = document.getElementById('canvas-wrapper');
    const rect = canvas.getBoundingClientRect();
    
    const currentX = Math.min(Math.max(0, e.clientX - rect.left), rect.width);
    const currentY = Math.min(Math.max(0, e.clientY - rect.top), rect.height);
    
    const width = Math.abs(currentX - state.startX);
    const height = Math.abs(currentY - state.startY);
    const left = Math.min(currentX, state.startX);
    const top = Math.min(currentY, state.startY);
    
    state.currentBox.style.width = `${width}px`;
    state.currentBox.style.height = `${height}px`;
    state.currentBox.style.left = `${left}px`;
    state.currentBox.style.top = `${top}px`;
}

function handleMouseUp(e) {
    if (!state.isDrawing) return;
    state.isDrawing = false;
    
    if (state.currentBox) {
        const w = parseInt(state.currentBox.style.width);
        const h = parseInt(state.currentBox.style.height);
        
        if (w < 20 || h < 20) {
            state.currentBox.remove();
        } else {
            addDeleteButton(state.currentBox);
            // 这里不直接存入 annotations，而在切换/保存时统一存
            // 或者实时更新也行。为了简单，我们在切换/保存时遍历 DOM。
        }
        state.currentBox = null;
        updateCount();
    }
}

function addDeleteButton(box) {
    const closeBtn = document.createElement('div');
    closeBtn.className = 'delete-btn';
    closeBtn.innerHTML = '×';
    closeBtn.onclick = function() {
        this.parentElement.remove();
        updateCount();
    };
    box.appendChild(closeBtn);
}

function updateCount() {
    const count = document.querySelectorAll('.bbox').length;
    document.getElementById('count-display').textContent = count;
    
    // 可以在这里实时更新 state.scenes[currentIndex].annotations
    // 但为了性能，等到切换时再做，或者这里做也行。
}

function setupEventListeners() {
    document.getElementById('prev-image-btn').addEventListener('click', handlePrevImage);
    document.getElementById('next-image-btn').addEventListener('click', handleNextImage);
    document.getElementById('start-training-btn').addEventListener('click', startTraining);
}

// 保存当前画布的标注到 state.scenes
async function saveCurrentState() {
    const canvasWrapper = document.getElementById('canvas-wrapper');
    const width = canvasWrapper.clientWidth;
    const height = canvasWrapper.clientHeight;
    
    const boxElements = document.querySelectorAll('.bbox');
    const annotations = Array.from(boxElements).map(el => {
        const boxRect = el.getBoundingClientRect();
        const wrapperRect = canvasWrapper.getBoundingClientRect();
        
        // 归一化坐标
        return {
            type: el.dataset.type,
            x: Number(((boxRect.left - wrapperRect.left) / width).toFixed(3)),
            y: Number(((boxRect.top - wrapperRect.top) / height).toFixed(3)),
            w: Number((boxRect.width / width).toFixed(3)),
            h: Number((boxRect.height / height).toFixed(3))
        };
    });
    
    state.scenes[state.currentIndex].annotations = annotations;
    
    // 同时生成一张图片存起来，用于最终导出
    // 注意：这个生成过程可能有点慢，优化体验可以加 loading
    const imageData = await generateSceneImage(state.currentIndex);
    state.scenes[state.currentIndex].imageData = imageData;
}

// 只是生成图片数据
async function generateSceneImage(index) {
    const scene = state.scenes[index];
    const container = document.getElementById('canvas-wrapper');
    const width = container.clientWidth;
    const height = container.clientHeight;
    
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    
    // 背景
    const gradient = ctx.createRadialGradient(width/2, height/2, 0, width/2, height/2, Math.max(width, height));
    gradient.addColorStop(0, '#142346');
    gradient.addColorStop(1, '#050c23');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    
    // 目标
    scene.targets.forEach(target => {
        ctx.font = `${target.size}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(target.emoji, target.x * width, target.y * height);
    });
    
    return canvas.toDataURL('image/png');
}

async function handlePrevImage() {
    if (state.currentIndex > 0) {
        await saveCurrentState(); // 切走前保存
        renderScene(state.currentIndex - 1);
    }
}

async function handleNextImage() {
    const btn = document.getElementById('next-image-btn');
    const originalText = btn.innerHTML;
    
    btn.disabled = true;
    btn.innerHTML = 'Processing...';
    
    await saveCurrentState(); // 保存当前
    
    if (state.currentIndex < state.totalScenes - 1) {
        renderScene(state.currentIndex + 1);
        btn.disabled = false;
        // renderScene 内部会重置按钮文字
    } else {
        // 已经是最后一张，点击则是完成
        startTraining();
        // 恢复按钮状态在 startTraining 里处理
        setTimeout(() => {
             btn.disabled = false;
             btn.innerHTML = originalText;
        }, 500);
    }
}

async function startTraining() {
    // 确保当前也保存了
    await saveCurrentState();
    
    // 检查是否有数据
    const validScenes = state.scenes.filter(s => s.annotations.length > 0);
    if (validScenes.length === 0) {
        alert('请至少在图片上进行标注。');
        return;
    }
    
    // 构造最终 dataset 格式
    state.dataset = validScenes.map(scene => {
        // 转换 annotations 格式适配旧逻辑
        const boxes = scene.annotations.map((anno, idx) => {
             const config = CONFIG.types[anno.type];
             return {
                id: `box-${scene.id}-${idx}`,
                label: config.label,
                scenario: anno.type, // 简单映射
                x: anno.x,
                y: anno.y,
                width: anno.w,
                height: anno.h,
                confidence: 1.0,
                color: config.color
             };
        });
        
        // 确定场景类型
        const typeCounts = {};
        boxes.forEach(b => typeCounts[b.scenario] = (typeCounts[b.scenario] || 0) + 1);
        let maxType = 'soloRide';
        let maxCount = 0;
        for(let t in typeCounts) {
            if(typeCounts[t] > maxCount) { maxCount = typeCounts[t]; maxType = t; }
        }
        
        return {
            id: `sample-${scene.id}`,
            image: scene.imageData,
            scenario: maxType,
            boxes: boxes,
            capturedAt: Date.now()
        };
    });
    
    // 存入 LocalStorage
    localStorage.setItem(DATASET_STORAGE_KEY, JSON.stringify(state.dataset));
    
    // 跳转到训练页面
    window.location.href = 'learnbase2.html';
}

function showTrainingOverlay() {
    const btn = document.getElementById('start-training-btn');
    btn.disabled = true;
    btn.innerHTML = '<span class="btn-icon">⚙️</span> 训练中...';
    
    const overlay = document.createElement('div');
    overlay.className = 'training-overlay';
    overlay.innerHTML = `
        <div class="training-modal">
            <div class="training-icon">🧠</div>
            <h3>正在训练目标检测模型</h3>
            <p style="color:#9fb0ff; font-size:14px; margin-bottom:10px;">数据集包含 ${state.dataset.length} 张图片</p>
            <div class="progress-bar">
                <div class="progress-fill"></div>
            </div>
            <div class="training-log">
                <p>Initializing...</p>
            </div>
        </div>
    `;
    document.body.appendChild(overlay);
    
    const log = overlay.querySelector('.training-log');
    const fill = overlay.querySelector('.progress-fill');
    let step = 0;
    
    const interval = setInterval(() => {
        step++;
        fill.style.width = `${step * 10}%`;
        
        const loss = (0.9 * Math.pow(0.8, step)).toFixed(3);
        log.innerHTML += `<p>Epoch ${step}/10: Loss = ${loss}</p>`;
        log.scrollTop = log.scrollHeight;
        
        if (step >= 10) {
            clearInterval(interval);
            setTimeout(() => {
                overlay.remove();
                alert('训练完成！模型已学会识别自行车、汽车和船舶。即将在3D空间中查看训练过程...');
                window.location.href = 'learnbase2.html'; 
                // 恢复按钮
                btn.disabled = false;
                btn.innerHTML = '<span class="btn-icon">🚀</span> 完成标注并训练';
            }, 500);
        }
    }, 300);
}
