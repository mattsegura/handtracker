# ASL Sign Language Learning App

An interactive web application for learning American Sign Language (ASL) alphabet using real-time hand tracking powered by MediaPipe.

## Features

### 🎯 Learning Modes

1. **Free Practice Mode**
   - Practice any ASL letter you want
   - Automatic detection and progress tracking
   - Perfect for exploring and experimenting

2. **Guided Mode**
   - Step-by-step learning through the alphabet
   - Visual reference and instructions for each letter
   - Automatic progression when you master each letter

3. **Quiz Mode**
   - Random letter challenges
   - Score tracking
   - Test your knowledge and speed

4. **Word Building Mode**
   - Spell complete words letter by letter
   - Practice common words like HELLO, WORLD, SIGN, LEARN, HAND
   - Real-time feedback on your progress

### 📊 Progress Tracking

- **26-Letter Progress Bar**: Visual representation of your learning journey
- **Alphabet Grid**: See which letters you've mastered (highlighted in green)
- **localStorage Persistence**: Your progress is saved automatically
- **Practice Statistics**: Track how many times you've practiced each letter

### 🎨 Visual Features

- **Real-time Hand Tracking**: Powered by MediaPipe Hands
- **Confidence Meter**: See how accurately you're forming each letter
- **Landmark Visualization**: Toggle hand landmarks and connections
- **Mirror Mode**: Flip the video for easier practice
- **FPS Counter**: Monitor performance
- **Success Feedback**: Visual and audio feedback when you get it right

### 🔤 ASL Alphabet Detection

The app can detect all 26 letters of the ASL alphabet:
- **A-Z**: Complete alphabet coverage
- **Stable Detection**: Requires consistent hand position for accurate recognition
- **Real-time Feedback**: Instant visual confirmation

## How to Use

1. **Allow Camera Access**: Grant permission when prompted
2. **Choose a Learning Mode**: Select from Free, Guided, Quiz, or Word modes
3. **Position Your Hand**: Keep your hand visible in the camera frame
4. **Form the Letter**: Follow the on-screen instructions
5. **Hold Steady**: Maintain the position for accurate detection
6. **Track Progress**: Watch your learned letters light up in the alphabet grid

## Technical Details

### Technologies Used
- **MediaPipe Hands**: Real-time hand landmark detection
- **Vanilla JavaScript**: No framework dependencies
- **HTML5 Canvas**: For drawing hand landmarks
- **localStorage**: For persistent progress tracking
- **Web Audio API**: For success sound effects

### Hand Tracking
- **Max Hands**: 1 (focused learning experience)
- **Model Complexity**: 1 (balanced performance)
- **Detection Confidence**: 0.7
- **Tracking Confidence**: 0.5
- **Stable Detection Threshold**: 10 frames

### ASL Letter Detection Algorithm
The app uses geometric analysis of hand landmarks to detect ASL letters:
- **Finger Extension**: Checks if fingers are extended or curled
- **Finger Proximity**: Measures distances between fingertips
- **Hand Orientation**: Analyzes palm direction and hand angle
- **Thumb Position**: Special handling for thumb positioning
- **Multi-point Analysis**: Combines multiple landmark positions

## Tips for Best Results

1. **Good Lighting**: Ensure your hand is well-lit
2. **Plain Background**: Avoid busy backgrounds
3. **Steady Hand**: Hold your hand still for better detection
4. **Proper Distance**: Keep your hand at a comfortable distance from the camera
5. **Practice Regularly**: Consistency improves recognition accuracy

## Controls

- **Pause/Resume Tracking**: Stop or start hand detection
- **Toggle Landmarks**: Show/hide hand landmark points
- **Toggle Connections**: Show/hide lines connecting landmarks
- **Mirror Mode**: Flip the video horizontally

## Running the Application

### Option 1: Simple HTTP Server
```bash
npx http-server -p 3000
```

### Option 2: Python HTTP Server
```bash
python3 -m http.server 3000
```

### Option 3: Node.js HTTP Server
```bash
node -e "const http = require('http'); const fs = require('fs'); const path = require('path'); const server = http.createServer((req, res) => { const filePath = req.url === '/' ? '/index.html' : req.url; const fullPath = path.join(__dirname, filePath); fs.readFile(fullPath, (err, data) => { if (err) { res.writeHead(404); res.end('Not found'); return; } const ext = path.extname(fullPath); const contentType = ext === '.html' ? 'text/html' : ext === '.js' ? 'application/javascript' : 'text/plain'; res.writeHead(200, {'Content-Type': contentType}); res.end(data); }); }); server.listen(3000, () => console.log('Server running on port 3000'));"
```

Then open your browser to `http://localhost:3000`

## Browser Compatibility

- Chrome/Edge: ✅ Full support
- Firefox: ✅ Full support
- Safari: ✅ Full support (requires camera permissions)
- Mobile browsers: ✅ Supported (responsive design)

## Privacy

- All processing happens locally in your browser
- No data is sent to external servers
- Camera feed is not recorded or stored
- Progress is saved only in your browser's localStorage

## Future Enhancements

- [ ] Add more ASL signs (words, phrases)
- [ ] Implement difficulty levels
- [ ] Add multiplayer challenges
- [ ] Include video tutorials for each letter
- [ ] Support for other sign languages
- [ ] Export progress reports
- [ ] Gamification with achievements and badges

## License

MIT License - Feel free to use and modify for your learning needs!

## Credits

- **MediaPipe**: Google's ML solution for hand tracking
- **Font**: Inter by Rasmus Andersson
- **Design**: Modern gradient UI with accessibility in mind

---

**Start learning ASL today! 🤟**
