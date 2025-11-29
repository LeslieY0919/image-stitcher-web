let images = []; 
let previewTimeout = null; 

// DOM 元素
const fileInput = document.getElementById('fileInput');
const dropArea = document.getElementById('dropArea');
const imgListEl = document.getElementById('imgList');
const emptyState = document.getElementById('emptyState');
const addMoreBtn = document.getElementById('addMoreBtn');
const clearBtn = document.getElementById('clearBtn');
const previewMask = document.getElementById('previewMask'); 

// 预览相关
const scrollContainer = document.getElementById('scrollContainer');
const previewCanvas = document.getElementById('previewCanvas');
const ctxPreview = previewCanvas.getContext('2d');
const placeholder = document.getElementById('placeholder');
const zoomToolbar = document.getElementById('zoomToolbar');
const zoomSlider = document.getElementById('zoomSlider');
const zoomValue = document.getElementById('zoomValue');

// 鹰眼相关
const minimap = document.getElementById('minimap');
const miniCanvas = document.getElementById('miniCanvas');
const ctxMini = miniCanvas.getContext('2d');
const miniViewport = document.getElementById('miniViewport');

const exportBtn = document.getElementById('exportBtn');
const loading = document.getElementById('loading');
const alignSelect = document.getElementById('alignSelect');
const scaleSelect = document.getElementById('scaleSelect');
const formatSelect = document.getElementById('formatSelect');

// --- 0. 辅助: 带遮罩的预览更新 ---
function updatePreviewWithMask() {
    if(images.length === 0) return;
    previewMask.style.display = 'flex';
    if(previewTimeout) clearTimeout(previewTimeout);
    previewTimeout = setTimeout(() => {
        updatePreview(); 
        previewMask.style.display = 'none';
    }, 50);
}

// --- 1. 文件上传交互 ---
function triggerFileUpload() {
    fileInput.value = ''; 
    fileInput.click();
}

dropArea.onclick = (e) => {
    if (e.target.closest('.btn-action')) return;
    if (images.length > 0 && !e.target.closest('#addMoreBtn')) return;
    triggerFileUpload();
};

fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) handleFiles(e.target.files);
});

// 仅保留文件上传的拖拽，移除排序拖拽
dropArea.addEventListener('dragover', (e) => { 
    e.preventDefault(); 
    if (e.dataTransfer.types.includes('Files')) dropArea.classList.add('drag-over-upload'); 
});
dropArea.addEventListener('dragleave', (e) => { 
    e.preventDefault(); 
    dropArea.classList.remove('drag-over-upload'); 
});
dropArea.addEventListener('drop', (e) => { 
    e.preventDefault(); 
    dropArea.classList.remove('drag-over-upload'); 
    if (e.dataTransfer.files.length > 0) handleFiles(e.dataTransfer.files);
});

// 全局防止拖拽打开图片
document.addEventListener('dragover', e => e.preventDefault());
document.addEventListener('drop', e => e.preventDefault());

// --- 2. 图片处理 ---
async function handleFiles(files) {
    showLoading(true);
    const arr = Array.from(files).filter(f => f.type.startsWith('image/'));
    
    if(arr.length === 0) {
        showLoading(false);
        return;
    }

    for (const file of arr) {
        try {
            const img = await loadImage(file);
            images.push({ 
                id: Math.random().toString(36).substr(2, 9), 
                file, 
                img, 
                w: img.naturalWidth, 
                h: img.naturalHeight 
            });
        } catch (err) { console.error("加载失败", err); }
    }
    
    renderList();
    updatePreviewWithMask(); 
    showLoading(false);
}

function loadImage(file) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = URL.createObjectURL(file);
    });
}

clearBtn.onclick = () => {
    images.forEach(item => URL.revokeObjectURL(item.img.src)); 
    images = [];
    renderList();
    updatePreviewWithMask();
};

// --- 3. 列表渲染 (纯净版，无拖拽) ---
function renderList() {
    const hasImages = images.length > 0;
    emptyState.style.display = hasImages ? 'none' : 'flex';
    imgListEl.style.display = hasImages ? 'block' : 'none';
    addMoreBtn.style.display = hasImages ? 'block' : 'none';
    exportBtn.disabled = !hasImages;
    placeholder.style.display = hasImages ? 'none' : 'flex';
    previewCanvas.style.display = hasImages ? 'block' : 'none';
    zoomToolbar.style.display = hasImages ? 'flex' : 'none';
    minimap.style.display = hasImages ? 'flex' : 'none';

    if (!hasImages) {
        previewMask.style.display = 'none';
        return;
    }

    imgListEl.innerHTML = '';
    images.forEach((item, idx) => {
        const isFirst = idx === 0;
        const isLast = idx === images.length - 1;

        const div = document.createElement('div');
        div.className = 'img-item';
        // 不再设置 draggable 属性

        div.innerHTML = `
            <img src="${item.img.src}" class="img-thumb">
            <div class="img-info">
                <div class="img-name">${item.file.name}</div>
                <div class="img-meta">${item.w}×${item.h}</div>
            </div>
            <div class="action-group">
                <button class="btn-action" onclick="moveItem(${idx}, -1)" ${isFirst ? 'disabled' : ''} title="上移">▲</button>
                <button class="btn-action" onclick="moveItem(${idx}, 1)" ${isLast ? 'disabled' : ''} title="下移">▼</button>
                <button class="btn-action btn-del" onclick="delItem(${idx})" title="删除">×</button>
            </div>
        `;
        imgListEl.appendChild(div);
    });
}

// --- 4. 按钮操作 ---
window.moveItem = (idx, dir) => {
    if (idx+dir < 0 || idx+dir >= images.length) return;
    [images[idx], images[idx+dir]] = [images[idx+dir], images[idx]];
    renderList();
    updatePreviewWithMask();
};

window.delItem = (idx) => {
    URL.revokeObjectURL(images[idx].img.src);
    images.splice(idx, 1);
    renderList();
    updatePreviewWithMask();
};

// --- 5. 预览与鹰眼 ---
let previewData = { canvasWidth: 0, canvasHeight: 0 };
[alignSelect, scaleSelect].forEach(el => el.addEventListener('change', updatePreviewWithMask));

function updatePreview() {
    if (!images.length) return;
    
    const align = alignSelect.value;
    let maxW = 0;
    images.forEach(i => maxW = Math.max(maxW, i.w));
    
    let totalH = 0;
    images.forEach(i => {
        const w = (align === 'scale') ? maxW : i.w;
        const h = i.h * (w / i.w);
        totalH += h;
    });

    const MAX_PREVIEW_WIDTH = 1500; 
    const scale = Math.min(1, MAX_PREVIEW_WIDTH / maxW);
    
    previewCanvas.width = maxW * scale;
    previewCanvas.height = totalH * scale;
    
    ctxPreview.fillStyle = '#fff';
    ctxPreview.fillRect(0, 0, previewCanvas.width, previewCanvas.height);
    
    let cy = 0;
    images.forEach(i => {
        const finalW = (align === 'scale') ? maxW : i.w;
        const finalH = i.h * (finalW / i.w);
        const drawW = finalW * scale;
        const drawH = finalH * scale;
        const dx = (previewCanvas.width - drawW) / 2;
        ctxPreview.drawImage(i.img, dx, cy, drawW, drawH);
        cy += drawH;
    });

    previewData.canvasWidth = previewCanvas.width;
    previewData.canvasHeight = previewCanvas.height;
    drawMinimap();
    
    if(zoomSlider.value == 30) setZoomLevel(30);
    else setZoomLevel(zoomSlider.value);
}

function drawMinimap() {
    const MAX_MAP_WIDTH = 140; 
    const MAX_MAP_HEIGHT = window.innerHeight * 0.75; 
    const ratio = previewData.canvasHeight / previewData.canvasWidth;
    let mapW = MAX_MAP_WIDTH;
    let mapH = mapW * ratio;
    if (mapH > MAX_MAP_HEIGHT) { mapH = MAX_MAP_HEIGHT; mapW = mapH / ratio; }

    miniCanvas.width = mapW;
    miniCanvas.height = mapH;
    ctxMini.imageSmoothingEnabled = true;
    ctxMini.imageSmoothingQuality = 'medium';
    ctxMini.drawImage(previewCanvas, 0, 0, mapW, mapH);
    updateMinimapViewport();
}

function setZoomLevel(percent) {
    if(!previewCanvas) return;
    const containerWidth = scrollContainer.clientWidth - 40; 
    let cssWidth;
    if (percent <= 10) {
        cssWidth = containerWidth + 'px';
        zoomValue.innerText = "适应";
    } else {
        const scale = percent / 30; 
        cssWidth = (containerWidth * scale) + 'px';
        zoomValue.innerText = percent + "%";
    }
    previewCanvas.style.width = cssWidth;
    previewCanvas.style.height = 'auto'; 
    setTimeout(updateMinimapViewport, 50);
}
zoomSlider.addEventListener('input', (e) => setZoomLevel(e.target.value));

let ticking = false;
scrollContainer.addEventListener('scroll', () => {
    if (!ticking) {
        window.requestAnimationFrame(() => {
            updateMinimapViewport();
            ticking = false;
        });
        ticking = true;
    }
});

function updateMinimapViewport() {
    const contentHeight = scrollContainer.scrollHeight;
    const visibleHeight = scrollContainer.clientHeight;
    const scrollTop = scrollContainer.scrollTop;
    const mapHeight = miniCanvas.height;
    const mapWidth = miniCanvas.width;
    let viewportHeight = (visibleHeight / contentHeight) * mapHeight;
    viewportHeight = Math.max(4, viewportHeight); 
    let viewportTop = (scrollTop / contentHeight) * mapHeight;

    miniViewport.style.height = viewportHeight + 'px';
    miniViewport.style.top = viewportTop + 'px';
    miniViewport.style.width = mapWidth + 'px';
}

let isDraggingMap = false;
minimap.addEventListener('mousedown', (e) => { isDraggingMap = true; moveScrollByMinimap(e); });
document.addEventListener('mousemove', (e) => { if (isDraggingMap) { e.preventDefault(); moveScrollByMinimap(e); } });
document.addEventListener('mouseup', () => { isDraggingMap = false; });

function moveScrollByMinimap(e) {
    const rect = minimap.getBoundingClientRect();
    const relativeY = e.clientY - rect.top;
    const viewportHeight = parseFloat(miniViewport.style.height || 20);
    let percent = (relativeY - viewportHeight/2) / (miniCanvas.height - viewportHeight);
    percent = Math.max(0, Math.min(1, percent));
    const maxScroll = scrollContainer.scrollHeight - scrollContainer.clientHeight;
    scrollContainer.scrollTop = maxScroll * percent;
}

// --- 6. 导出 ---
exportBtn.onclick = async () => {
    showLoading(true);
    setTimeout(async () => {
        const blob = await generateBlob();
        const fmt = formatSelect.value;
        const ext = fmt === 'image/jpeg' ? 'jpg' : 'png';
        const defaultName = `stitch_${Date.now()}.${ext}`;

        if ('showSaveFilePicker' in window) {
            try {
                const handle = await window.showSaveFilePicker({
                    suggestedName: defaultName,
                    types: [{ description: '拼接长图', accept: { [fmt]: [`.${ext}`] } }],
                });
                const writable = await handle.createWritable();
                await writable.write(blob);
                await writable.close();
            } catch (err) {
                if (err.name !== 'AbortError') fallbackDownload(blob, defaultName);
            }
        } else {
            fallbackDownload(blob, defaultName);
        }
        showLoading(false);
    }, 50);
};

function fallbackDownload(blob, filename) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function generateBlob() {
    return new Promise((resolve) => {
        const align = alignSelect.value;
        const scale = parseFloat(scaleSelect.value);
        const fmt = formatSelect.value;
        let maxW = 0;
        images.forEach(i => maxW = Math.max(maxW, i.w));
        let totalH = 0;
        images.forEach(i => {
            const w = (align === 'scale') ? maxW : i.w;
            totalH += i.h * (w / i.w);
        });
        const outW = Math.round(maxW * scale);
        const outH = Math.round(totalH * scale);
        const cvs = document.createElement('canvas');
        cvs.width = outW; cvs.height = outH;
        const ctx = cvs.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, outW, outH);
        ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
        let cy = 0;
        images.forEach(i => {
            const rawW = (align === 'scale') ? maxW : i.w;
            const rawH = i.h * (rawW / i.w);
            const drawW = Math.round(rawW * scale);
            const drawH = Math.round(rawH * scale);
            const dx = Math.round((outW - drawW) / 2);
            ctx.drawImage(i.img, dx, Math.round(cy), drawW, drawH);
            cy += rawH * scale; 
        });
        cvs.toBlob(blob => { resolve(blob); cvs.width = 1; cvs.height = 1; }, fmt, 0.92);
    });
}

function showLoading(show) { loading.style.display = show ? 'flex' : 'none'; }