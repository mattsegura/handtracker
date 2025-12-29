(function() {
    'use strict';

    const videoElement = document.getElementById('webcam');
    const canvasElement = document.getElementById('canvas');
    const canvasCtx = canvasElement.getContext('2d');
    const loadingOverlay = document.getElementById('loadingOverlay');
    const fpsCounter = document.getElementById('fpsCounter');
    const trackingStatus = document.getElementById('trackingStatus');
    const gestureName = document.getElementById('gestureName');
    const toggleTrackingBtn = document.getElementById('toggleTracking');
    const toggleLandmarksBtn = document.getElementById('toggleLandmarks');
    const toggleConnectionsBtn = document.getElementById('toggleConnections');
    const mirrorModeBtn = document.getElementById('mirrorMode');
    const landmarksList = document.getElementById('landmarksList');
    const wristCoords = document.getElementById('wristCoords');
    const thumbCoords = document.getElementById('thumbCoords');
    const indexCoords = document.getElementById('indexCoords');

    let isTracking = true;
    let showLandmarks = true;
    let showConnections = true;
    let mirrorMode = true;
    let lastFrameTime = performance.now();
    let frameCount = 0;
    let fps = 0;

    const handTracking = new Hands({
        locateFile: (file) => {
            return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
        }
    });

    handTracking.setOptions({
        maxNumHands: 2,
        modelComplexity: 1,
        minDetectionConfidence: 0.7,
        minTrackingConfidence: 0.5
    });

    handTracking.onResults(onResults);

    function onResults(results) {
        const now = performance.now();
        frameCount++;

        if (now - lastFrameTime >= 1000) {
            fps = frameCount;
            frameCount = 0;
            lastFrameTime = now;
            fpsCounter.textContent = `FPS: ${fps}`;
        }

        canvasCtx.save();
        canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);

        if (results.image) {
            canvasCtx.drawImage(results.image, 0, 0, canvasElement.width, canvasElement.height);
        }

        if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
            for (const landmarks of results.multiHandLandmarks) {
                if (showConnections) {
                    drawConnections(landmarks);
                }
                if (showLandmarks) {
                    drawLandmarks(landmarks);
                }

                const gesture = detectGesture(landmarks);
                gestureName.textContent = gesture;

                updateLandmarkDisplay(landmarks);
            }

            updateStatus(true);
        } else {
            updateStatus(false);
            gestureName.textContent = '--';
            wristCoords.textContent = '--';
            thumbCoords.textContent = '--';
            indexCoords.textContent = '--';
        }

        canvasCtx.restore();
    }

    function drawConnections(landmarks) {
        const connections = [
            [0, 1], [1, 2], [2, 3], [3, 4],
            [0, 5], [5, 6], [6, 7], [7, 8],
            [0, 9], [9, 10], [10, 11], [11, 12],
            [0, 13], [13, 14], [14, 15], [15, 16],
            [0, 17], [17, 18], [18, 19], [19, 20],
            [5, 9], [9, 13], [13, 17]
        ];

        canvasCtx.strokeStyle = 'rgba(0, 212, 255, 0.6)';
        canvasCtx.lineWidth = 2;

        connections.forEach(([i, j]) => {
            const landmark1 = landmarks[i];
            const landmark2 = landmarks[j];
            const x1 = landmark1.x * canvasElement.width;
            const y1 = landmark1.y * canvasElement.height;
            const x2 = landmark2.x * canvasElement.width;
            const y2 = landmark2.y * canvasElement.height;

            canvasCtx.beginPath();
            canvasCtx.moveTo(x1, y1);
            canvasCtx.lineTo(x2, y2);
            canvasCtx.stroke();
        });
    }

    function drawLandmarks(landmarks) {
        landmarks.forEach((landmark, index) => {
            const x = landmark.x * canvasElement.width;
            const y = landmark.y * canvasElement.height;

            const isFingerTip = [4, 8, 12, 16, 20].includes(index);
            const radius = isFingerTip ? 6 : 4;

            canvasCtx.beginPath();
            canvasCtx.arc(x, y, radius, 0, 2 * Math.PI);

            if (isFingerTip) {
                canvasCtx.fillStyle = '#7c3aed';
            } else {
                canvasCtx.fillStyle = '#00d4ff';
            }

            canvasCtx.fill();

            canvasCtx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
            canvasCtx.lineWidth = 1;
            canvasCtx.stroke();
        });
    }

    function detectGesture(landmarks) {
        const thumbTip = landmarks[4];
        const indexTip = landmarks[8];
        const middleTip = landmarks[12];
        const ringTip = landmarks[16];
        const pinkyTip = landmarks[20];
        const thumbIP = landmarks[3];
        const indexPIP = landmarks[6];
        const wrist = landmarks[0];

        const isOpenHand =
            indexTip.y < landmarks[5].y &&
            middleTip.y < landmarks[9].y &&
            ringTip.y < landmarks[13].y &&
            pinkyTip.y < landmarks[17].y &&
            thumbTip.x > landmarks[2].x;

        if (isOpenHand) {
            return '✋ Open Palm';
        }

        const isFist =
            indexTip.y > indexPIP.y &&
            middleTip.y > landmarks[10].y &&
            ringTip.y > landmarks[14].y &&
            pinkyTip.y > landmarks[18].y;

        if (isFist) {
            return '✊ Fist';
        }

        const isPointing =
            indexTip.y < landmarks[5].y &&
            middleTip.y > landmarks[10].y &&
            ringTip.y > landmarks[14].y &&
            pinkyTip.y > landmarks[18].y;

        if (isPointing) {
            return '👆 Pointing';
        }

        const isThumbsUp =
            thumbTip.y < thumbIP.y &&
            indexTip.y > indexPIP.y &&
            middleTip.y > landmarks[10].y;

        if (isThumbsUp) {
            return '👍 Thumbs Up';
        }

        const isPeace =
            indexTip.y < landmarks[5].y &&
            middleTip.y < landmarks[9].y &&
            ringTip.y > landmarks[14].y &&
            pinkyTip.y > landmarks[18].y;

        if (isPeace) {
            return '✌️ Peace Sign';
        }

        const isILoveYou =
            indexTip.y < landmarks[5].y &&
            middleTip.y < landmarks[9].y &&
            thumbTip.x < landmarks[2].x &&
            ringTip.y > landmarks[14].y &&
            pinkyTip.y > landmarks[18].y;

        if (isILoveYou) {
            return '🤟 ILY Sign';
        }

        const isCallMe =
            thumbTip.x < landmarks[3].x &&
            pinkyTip.y < landmarks[17].y &&
            indexTip.y > landmarks[5].y &&
            middleTip.y > landmarks[9].y &&
            ringTip.y > landmarks[14].y;

        if (isCallMe) {
            return '🤙 Call Me';
        }

        const isRock =
            indexTip.y > landmarks[5].y &&
            middleTip.y > landmarks[9].y &&
            ringTip.y > landmarks[14].y &&
            pinkyTip.y < landmarks[17].y;

        if (isRock) {
            return '🤘 Rock On';
        }

        return '👋 Hand Detected';
    }

    function updateLandmarkDisplay(landmarks) {
        const wristLandmark = landmarks[0];
        const thumbLandmark = landmarks[4];
        const indexLandmark = landmarks[8];

        wristCoords.textContent = `${Math.round(wristLandmark.x * 100)}%, ${Math.round(wristLandmark.y * 100)}%`;
        thumbCoords.textContent = `${Math.round(thumbLandmark.x * 100)}%, ${Math.round(thumbLandmark.y * 100)}%`;
        indexCoords.textContent = `${Math.round(indexLandmark.x * 100)}%, ${Math.round(indexLandmark.y * 100)}%`;
    }

    function updateStatus(isTrackingActive) {
        if (isTrackingActive) {
            trackingStatus.className = 'status-badge active';
            trackingStatus.innerHTML = '<span class="status-dot"></span><span>Tracking</span>';
        } else {
            trackingStatus.className = 'status-badge inactive';
            trackingStatus.innerHTML = '<span class="status-dot"></span><span>No Hand Detected</span>';
        }
    }

    function setupControls() {
        toggleTrackingBtn.addEventListener('click', () => {
            isTracking = !isTracking;
            toggleTrackingBtn.innerHTML = isTracking
                ? '<span>⏸</span> Pause Tracking'
                : '<span>▶</span> Resume Tracking';

            if (isTracking) {
                startCamera();
            } else {
                stopCamera();
            }
        });

        toggleLandmarksBtn.addEventListener('click', () => {
            showLandmarks = !showLandmarks;
            toggleLandmarksBtn.classList.toggle('active', !showLandmarks);
            toggleLandmarksBtn.innerHTML = showLandmarks
                ? '<span>◯</span> Hide Landmarks'
                : '<span>◉</span> Show Landmarks';
        });

        toggleConnectionsBtn.addEventListener('click', () => {
            showConnections = !showConnections;
            toggleConnectionsBtn.classList.toggle('active', !showConnections);
            toggleConnectionsBtn.innerHTML = showConnections
                ? '<span>━</span> Hide Connections'
                : '<span>╋</span> Show Connections';
        });

        mirrorModeBtn.addEventListener('click', () => {
            mirrorMode = !mirrorMode;
            videoElement.style.transform = mirrorMode ? 'scaleX(-1)' : 'scaleX(1)';
            canvasElement.style.transform = mirrorMode ? 'scaleX(-1)' : 'scaleX(1)';
            mirrorModeBtn.innerHTML = mirrorMode
                ? '<span>↔</span> Mirror Mode: ON'
                : '<span>↔</span> Mirror Mode: OFF';
        });
    }

    let camera = null;

    function startCamera() {
        camera = new Camera(videoElement, {
            onFrame: async () => {
                if (isTracking) {
                    await handTracking.send({ image: videoElement });
                }
            },
            width: 640,
            height: 480
        });

        camera.start()
            .then(() => {
                loadingOverlay.classList.add('hidden');
            })
            .catch((error) => {
                console.error('Camera error:', error);
                loadingOverlay.innerHTML = `
                    <div style="text-align: center; color: #ef4444;">
                        <p style="font-size: 1.2rem; margin-bottom: 10px;">Camera Access Error</p>
                        <p style="font-size: 0.9rem; color: #888;">Please allow camera access and refresh</p>
                    </div>
                `;
            });
    }

    function stopCamera() {
        if (camera) {
            camera.stop();
        }
    }

    function init() {
        setupControls();
        startCamera();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
