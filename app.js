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

    let isTracking = true;
    let showLandmarks = true;
    let showConnections = true;
    let mirrorMode = true;
    let lastFrameTime = performance.now();
    let frameCount = 0;
    let fps = 0;

    // Learning mode state
    let currentMode = 'free'; // 'free', 'guided', 'quiz', 'word'
    let targetLetter = null;
    let detectionHistory = [];
    let currentWord = '';
    let wordToSpell = '';
    let quizScore = 0;
    let quizTotal = 0;
    let lastDetectedLetter = null;
    let detectionConfidence = 0;
    let stableDetectionCount = 0;
    const STABLE_DETECTION_THRESHOLD = 10;

    // Progress tracking
    let learnedLetters = new Set(JSON.parse(localStorage.getItem('learnedLetters') || '[]'));
    let practiceStats = JSON.parse(localStorage.getItem('practiceStats') || '{}');

    const handTracking = new Hands({
        locateFile: (file) => {
            return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
        }
    });

    handTracking.setOptions({
        maxNumHands: 1,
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
            const landmarks = results.multiHandLandmarks[0];
            
            if (showConnections) {
                drawConnections(landmarks);
            }
            if (showLandmarks) {
                drawLandmarks(landmarks);
            }

            const detectedLetter = detectASLLetter(landmarks);
            handleLetterDetection(detectedLetter);

            updateStatus(true);
        } else {
            updateStatus(false);
            gestureName.textContent = '--';
            resetDetection();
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

    // Helper functions for ASL detection
    function distance(p1, p2) {
        return Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2) + Math.pow(p1.z - p2.z, 2));
    }

    function isFingerExtended(landmarks, fingerTip, fingerPIP) {
        return landmarks[fingerTip].y < landmarks[fingerPIP].y;
    }

    function isFingerCurled(landmarks, fingerTip, fingerPIP) {
        return landmarks[fingerTip].y > landmarks[fingerPIP].y;
    }

    function areFingersTogether(landmarks, finger1Tip, finger2Tip, threshold = 0.05) {
        return distance(landmarks[finger1Tip], landmarks[finger2Tip]) < threshold;
    }

    function getHandOrientation(landmarks) {
        const wrist = landmarks[0];
        const middleMCP = landmarks[9];
        return {
            isVertical: Math.abs(middleMCP.y - wrist.y) > Math.abs(middleMCP.x - wrist.x),
            isPalmUp: landmarks[0].y > landmarks[9].y,
            isPalmDown: landmarks[0].y < landmarks[9].y
        };
    }

    function detectASLLetter(landmarks) {
        // Finger indices
        const THUMB_TIP = 4, THUMB_IP = 3, THUMB_MCP = 2;
        const INDEX_TIP = 8, INDEX_PIP = 6, INDEX_MCP = 5;
        const MIDDLE_TIP = 12, MIDDLE_PIP = 10, MIDDLE_MCP = 9;
        const RING_TIP = 16, RING_PIP = 14, RING_MCP = 13;
        const PINKY_TIP = 20, PINKY_PIP = 18, PINKY_MCP = 17;
        const WRIST = 0;

        const orientation = getHandOrientation(landmarks);

        // Check for A - Fist with thumb on side
        const indexCurled = isFingerCurled(landmarks, INDEX_TIP, INDEX_PIP);
        const middleCurled = isFingerCurled(landmarks, MIDDLE_TIP, MIDDLE_PIP);
        const ringCurled = isFingerCurled(landmarks, RING_TIP, RING_PIP);
        const pinkyCurled = isFingerCurled(landmarks, PINKY_TIP, PINKY_PIP);
        const thumbOut = landmarks[THUMB_TIP].x > landmarks[INDEX_MCP].x - 0.05;
        
        if (indexCurled && middleCurled && ringCurled && pinkyCurled && thumbOut) {
            return 'A';
        }

        // Check for B - Flat hand, thumb across palm
        const indexExtended = isFingerExtended(landmarks, INDEX_TIP, INDEX_PIP);
        const middleExtended = isFingerExtended(landmarks, MIDDLE_TIP, MIDDLE_PIP);
        const ringExtended = isFingerExtended(landmarks, RING_TIP, RING_PIP);
        const pinkyExtended = isFingerExtended(landmarks, PINKY_TIP, PINKY_PIP);
        const thumbAcross = landmarks[THUMB_TIP].x > landmarks[INDEX_MCP].x && 
                           landmarks[THUMB_TIP].y > landmarks[THUMB_MCP].y;
        
        if (indexExtended && middleExtended && ringExtended && pinkyExtended && thumbAcross) {
            return 'B';
        }

        // Check for C - Curved hand
        const fingersCurved = landmarks[INDEX_TIP].x < landmarks[INDEX_MCP].x &&
                             landmarks[MIDDLE_TIP].x < landmarks[MIDDLE_MCP].x &&
                             landmarks[RING_TIP].x < landmarks[RING_MCP].x &&
                             landmarks[PINKY_TIP].x < landmarks[PINKY_MCP].x;
        const thumbCurved = landmarks[THUMB_TIP].y < landmarks[THUMB_MCP].y &&
                           landmarks[THUMB_TIP].y > landmarks[INDEX_TIP].y;
        
        if (fingersCurved && thumbCurved && !indexExtended) {
            return 'C';
        }

        // Check for D - Index up, thumb and middle touching
        const onlyIndexUp = indexExtended && !middleExtended && !ringExtended && !pinkyExtended;
        const thumbMiddleClose = areFingersTogether(landmarks, THUMB_TIP, MIDDLE_TIP, 0.06);
        
        if (onlyIndexUp && thumbMiddleClose) {
            return 'D';
        }

        // Check for E - All fingers curled down
        const allCurled = indexCurled && middleCurled && ringCurled && pinkyCurled;
        const thumbCurledDown = landmarks[THUMB_TIP].y > landmarks[THUMB_IP].y;
        
        if (allCurled && thumbCurledDown && !thumbOut) {
            return 'E';
        }

        // Check for F - Index and thumb touching, other fingers up
        const okSign = areFingersTogether(landmarks, THUMB_TIP, INDEX_TIP, 0.05);
        const otherFingersUp = middleExtended && ringExtended && pinkyExtended;
        
        if (okSign && otherFingersUp) {
            return 'F';
        }

        // Check for G - Index pointing sideways, thumb pointing up
        const indexSideways = Math.abs(landmarks[INDEX_TIP].x - landmarks[WRIST].x) > 
                             Math.abs(landmarks[INDEX_TIP].y - landmarks[WRIST].y);
        const thumbUp = landmarks[THUMB_TIP].y < landmarks[THUMB_MCP].y;
        
        if (indexSideways && thumbUp && !middleExtended && !ringExtended && !pinkyExtended) {
            return 'G';
        }

        // Check for H - Index and middle pointing sideways
        const twoFingersSideways = indexSideways && 
                                   Math.abs(landmarks[MIDDLE_TIP].x - landmarks[WRIST].x) > 
                                   Math.abs(landmarks[MIDDLE_TIP].y - landmarks[WRIST].y);
        
        if (twoFingersSideways && !ringExtended && !pinkyExtended) {
            return 'H';
        }

        // Check for I - Pinky up, others down
        const onlyPinkyUp = pinkyExtended && !indexExtended && !middleExtended && !ringExtended;
        
        if (onlyPinkyUp) {
            return 'I';
        }

        // Check for K - Index and middle up in V, thumb between
        const vShape = indexExtended && middleExtended && !ringExtended && !pinkyExtended;
        const thumbBetween = landmarks[THUMB_TIP].y < landmarks[INDEX_PIP].y &&
                            landmarks[THUMB_TIP].y > landmarks[INDEX_TIP].y;
        
        if (vShape && thumbBetween) {
            return 'K';
        }

        // Check for L - L shape with thumb and index
        const lShape = indexExtended && !middleExtended && !ringExtended && !pinkyExtended;
        const thumbPerpendicular = Math.abs(landmarks[THUMB_TIP].x - landmarks[INDEX_MCP].x) > 0.08;
        
        if (lShape && thumbPerpendicular && thumbUp) {
            return 'L';
        }

        // Check for M - Three fingers over thumb
        const threeFingersDown = indexCurled && middleCurled && ringCurled && !pinkyExtended;
        
        if (threeFingersDown && thumbOut) {
            return 'M';
        }

        // Check for N - Two fingers over thumb
        const twoFingersDown = indexCurled && middleCurled && !ringCurled && !pinkyExtended;
        
        if (twoFingersDown && thumbOut) {
            return 'N';
        }

        // Check for O - All fingers and thumb forming circle
        const allTogether = areFingersTogether(landmarks, THUMB_TIP, INDEX_TIP, 0.05) &&
                           areFingersTogether(landmarks, INDEX_TIP, MIDDLE_TIP, 0.05) &&
                           areFingersTogether(landmarks, MIDDLE_TIP, RING_TIP, 0.05) &&
                           areFingersTogether(landmarks, RING_TIP, PINKY_TIP, 0.05);
        
        if (allTogether) {
            return 'O';
        }

        // Check for P - Similar to K but pointing down
        if (vShape && thumbBetween && orientation.isPalmDown) {
            return 'P';
        }

        // Check for Q - Similar to G but pointing down
        if (indexSideways && thumbUp && orientation.isPalmDown) {
            return 'Q';
        }

        // Check for R - Index and middle crossed
        const rCross = indexExtended && middleExtended && !ringExtended && !pinkyExtended;
        const fingersCrossed = Math.abs(landmarks[INDEX_TIP].x - landmarks[MIDDLE_TIP].x) < 0.03;
        
        if (rCross && fingersCrossed) {
            return 'R';
        }

        // Check for S - Fist with thumb over fingers
        const fist = allCurled;
        const thumbOver = landmarks[THUMB_TIP].y < landmarks[INDEX_MCP].y;
        
        if (fist && thumbOver) {
            return 'S';
        }

        // Check for T - Thumb between index and middle
        const thumbBetweenIndexMiddle = landmarks[THUMB_TIP].y > landmarks[INDEX_PIP].y &&
                                        landmarks[THUMB_TIP].y < landmarks[INDEX_MCP].y;
        
        if (indexCurled && middleCurled && thumbBetweenIndexMiddle) {
            return 'T';
        }

        // Check for U - Index and middle up together
        const uShape = indexExtended && middleExtended && !ringExtended && !pinkyExtended;
        const fingersTogether = areFingersTogether(landmarks, INDEX_TIP, MIDDLE_TIP, 0.04);
        
        if (uShape && fingersTogether) {
            return 'U';
        }

        // Check for V - Index and middle up in V shape
        const vShapeWide = indexExtended && middleExtended && !ringExtended && !pinkyExtended;
        const fingersApart = distance(landmarks[INDEX_TIP], landmarks[MIDDLE_TIP]) > 0.06;
        
        if (vShapeWide && fingersApart) {
            return 'V';
        }

        // Check for W - Three fingers up
        const wShape = indexExtended && middleExtended && ringExtended && !pinkyExtended;
        
        if (wShape) {
            return 'W';
        }

        // Check for X - Index bent, hook shape
        const indexBent = landmarks[INDEX_TIP].y > landmarks[INDEX_PIP].y &&
                         landmarks[INDEX_PIP].y < landmarks[INDEX_MCP].y;
        
        if (indexBent && !middleExtended && !ringExtended && !pinkyExtended) {
            return 'X';
        }

        // Check for Y - Thumb and pinky out
        const yShape = thumbUp && pinkyExtended && !indexExtended && !middleExtended && !ringExtended;
        
        if (yShape) {
            return 'Y';
        }

        // Check for Z - Index pointing, making Z motion (simplified: just pointing)
        const pointing = indexExtended && !middleExtended && !ringExtended && !pinkyExtended;
        
        if (pointing && !thumbBetween) {
            return 'Z';
        }

        return null;
    }

    function handleLetterDetection(letter) {
        if (letter) {
            if (letter === lastDetectedLetter) {
                stableDetectionCount++;
            } else {
                lastDetectedLetter = letter;
                stableDetectionCount = 1;
            }

            if (stableDetectionCount >= STABLE_DETECTION_THRESHOLD) {
                detectionConfidence = Math.min(100, (stableDetectionCount / STABLE_DETECTION_THRESHOLD) * 100);
                
                // Update UI
                gestureName.textContent = letter;
                updateConfidenceDisplay(detectionConfidence);

                // Handle different modes
                if (currentMode === 'guided' && targetLetter === letter) {
                    handleCorrectLetter(letter);
                } else if (currentMode === 'quiz' && targetLetter === letter) {
                    handleQuizCorrect(letter);
                } else if (currentMode === 'word' && wordToSpell[currentWord.length] === letter) {
                    handleWordProgress(letter);
                } else if (currentMode === 'free') {
                    recordPractice(letter);
                }
            }
        } else {
            if (stableDetectionCount > 0) {
                stableDetectionCount--;
            }
        }
    }

    function resetDetection() {
        lastDetectedLetter = null;
        stableDetectionCount = 0;
        detectionConfidence = 0;
    }

    function handleCorrectLetter(letter) {
        learnedLetters.add(letter);
        localStorage.setItem('learnedLetters', JSON.stringify([...learnedLetters]));
        
        showFeedback('Correct! ✓', 'success');
        playSuccessSound();
        
        setTimeout(() => {
            nextGuidedLetter();
        }, 2000);
    }

    function handleQuizCorrect(letter) {
        quizScore++;
        quizTotal++;
        learnedLetters.add(letter);
        localStorage.setItem('learnedLetters', JSON.stringify([...learnedLetters]));
        
        updateQuizScore();
        showFeedback('Correct! ✓', 'success');
        
        setTimeout(() => {
            nextQuizLetter();
        }, 1500);
    }

    function handleWordProgress(letter) {
        currentWord += letter;
        updateWordDisplay();
        
        if (currentWord === wordToSpell) {
            showFeedback('Word Complete! 🎉', 'success');
            setTimeout(() => {
                resetWordMode();
            }, 2000);
        } else {
            showFeedback('Good! Next letter...', 'success');
            setTimeout(() => {
                updateTargetLetter(wordToSpell[currentWord.length]);
            }, 1000);
        }
    }

    function recordPractice(letter) {
        if (!practiceStats[letter]) {
            practiceStats[letter] = 0;
        }
        practiceStats[letter]++;
        localStorage.setItem('practiceStats', JSON.stringify(practiceStats));
        
        if (practiceStats[letter] >= 5) {
            learnedLetters.add(letter);
            localStorage.setItem('learnedLetters', JSON.stringify([...learnedLetters]));
        }
        
        updateProgressDisplay();
    }

    function showFeedback(message, type) {
        const feedbackEl = document.getElementById('feedbackMessage');
        if (feedbackEl) {
            feedbackEl.textContent = message;
            feedbackEl.className = `feedback-message ${type}`;
            feedbackEl.style.display = 'block';
            
            setTimeout(() => {
                feedbackEl.style.display = 'none';
            }, 2000);
        }
    }

    function playSuccessSound() {
        // Simple audio feedback using Web Audio API
        const audioContext = new (window.AudioContext || window.webkitAudioContext)();
        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);
        
        oscillator.frequency.value = 800;
        oscillator.type = 'sine';
        
        gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.3);
        
        oscillator.start(audioContext.currentTime);
        oscillator.stop(audioContext.currentTime + 0.3);
    }

    function updateConfidenceDisplay(confidence) {
        const confidenceBar = document.getElementById('confidenceBar');
        const confidenceText = document.getElementById('confidenceText');
        
        if (confidenceBar && confidenceText) {
            confidenceBar.style.width = `${confidence}%`;
            confidenceText.textContent = `${Math.round(confidence)}%`;
            
            if (confidence >= 80) {
                confidenceBar.style.background = 'linear-gradient(90deg, #22c55e, #16a34a)';
            } else if (confidence >= 50) {
                confidenceBar.style.background = 'linear-gradient(90deg, #eab308, #ca8a04)';
            } else {
                confidenceBar.style.background = 'linear-gradient(90deg, #ef4444, #dc2626)';
            }
        }
    }

    function updateProgressDisplay() {
        const progressEl = document.getElementById('progressCount');
        if (progressEl) {
            progressEl.textContent = `${learnedLetters.size}/26`;
        }
        
        const progressBar = document.getElementById('progressBar');
        if (progressBar) {
            const percentage = (learnedLetters.size / 26) * 100;
            progressBar.style.width = `${percentage}%`;
        }
    }

    function updateQuizScore() {
        const scoreEl = document.getElementById('quizScore');
        if (scoreEl) {
            scoreEl.textContent = `${quizScore}/${quizTotal}`;
        }
    }

    function updateWordDisplay() {
        const wordProgressEl = document.getElementById('wordProgress');
        if (wordProgressEl) {
            wordProgressEl.textContent = currentWord;
        }
    }

    function updateTargetLetter(letter) {
        targetLetter = letter;
        const targetEl = document.getElementById('targetLetter');
        if (targetEl) {
            targetEl.textContent = letter;
        }
        
        const referenceEl = document.getElementById('letterReference');
        if (referenceEl) {
            referenceEl.textContent = getLetterDescription(letter);
        }
    }

    function getLetterDescription(letter) {
        const descriptions = {
            'A': 'Make a fist with thumb on the side',
            'B': 'Flat hand with thumb across palm',
            'C': 'Curve your hand like the letter C',
            'D': 'Index finger up, thumb and middle touching',
            'E': 'Curl all fingers down over thumb',
            'F': 'Touch index and thumb, other fingers up',
            'G': 'Point index sideways, thumb up',
            'H': 'Point index and middle sideways',
            'I': 'Pinky finger up, others down',
            'K': 'Index and middle up in V, thumb between',
            'L': 'L shape with thumb and index',
            'M': 'Three fingers over thumb',
            'N': 'Two fingers over thumb',
            'O': 'All fingers forming a circle',
            'P': 'Like K but pointing down',
            'Q': 'Like G but pointing down',
            'R': 'Cross index and middle fingers',
            'S': 'Fist with thumb over fingers',
            'T': 'Thumb between index and middle',
            'U': 'Index and middle up together',
            'V': 'Index and middle up in V shape',
            'W': 'Three fingers up',
            'X': 'Bend index finger in hook shape',
            'Y': 'Thumb and pinky out',
            'Z': 'Point with index finger'
        };
        return descriptions[letter] || 'Practice this letter';
    }

    function nextGuidedLetter() {
        const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        const currentIndex = alphabet.indexOf(targetLetter);
        const nextIndex = (currentIndex + 1) % 26;
        updateTargetLetter(alphabet[nextIndex]);
    }

    function nextQuizLetter() {
        const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        const randomLetter = alphabet[Math.floor(Math.random() * 26)];
        updateTargetLetter(randomLetter);
    }

    function resetWordMode() {
        currentWord = '';
        const words = ['HELLO', 'WORLD', 'SIGN', 'LEARN', 'HAND'];
        wordToSpell = words[Math.floor(Math.random() * words.length)];
        updateTargetLetter(wordToSpell[0]);
        updateWordDisplay();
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

        // Mode selection buttons
        const freeModeBtn = document.getElementById('freeMode');
        const guidedModeBtn = document.getElementById('guidedMode');
        const quizModeBtn = document.getElementById('quizMode');
        const wordModeBtn = document.getElementById('wordMode');

        if (freeModeBtn) {
            freeModeBtn.addEventListener('click', () => {
                currentMode = 'free';
                targetLetter = null;
                updateModeUI('free');
            });
        }

        if (guidedModeBtn) {
            guidedModeBtn.addEventListener('click', () => {
                currentMode = 'guided';
                updateTargetLetter('A');
                updateModeUI('guided');
            });
        }

        if (quizModeBtn) {
            quizModeBtn.addEventListener('click', () => {
                currentMode = 'quiz';
                quizScore = 0;
                quizTotal = 0;
                nextQuizLetter();
                updateModeUI('quiz');
                updateQuizScore();
            });
        }

        if (wordModeBtn) {
            wordModeBtn.addEventListener('click', () => {
                currentMode = 'word';
                resetWordMode();
                updateModeUI('word');
            });
        }
    }

    function updateModeUI(mode) {
        const modes = ['free', 'guided', 'quiz', 'word'];
        modes.forEach(m => {
            const btn = document.getElementById(`${m}Mode`);
            const panel = document.getElementById(`${m}Panel`);
            
            if (btn) {
                if (m === mode) {
                    btn.classList.add('active');
                } else {
                    btn.classList.remove('active');
                }
            }
            
            if (panel) {
                panel.style.display = m === mode ? 'block' : 'none';
            }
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
        updateProgressDisplay();
        updateModeUI('free');
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
