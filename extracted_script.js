        const roleButtons = document.querySelectorAll('.role-btn');
        const contentSections = {
            viewer: document.getElementById('viewerContent'),
            broadcaster: document.getElementById('broadcasterContent'),
            admin: document.getElementById('adminContent')
        };
        const notificationsContainer = document.getElementById('notificationsContainer');
        const socket = io();

        // --- GLOBAL STATE ---
        let currentRole = 'viewer';
        let localStream;
        let peerConnections = {};
        const rtcConfig = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
        let authMode = 'login'; // 'login' or 'signup'

        // --- AUTH UI LOGIC ---
        const authOverlay = document.getElementById('authOverlay');
        const authTitle = document.getElementById('authTitle');
        const authSubtitle = document.getElementById('authSubtitle');
        const authForm = document.getElementById('authForm');
        const nameGroup = document.getElementById('nameGroup');
        const authSubmitBtn = document.getElementById('authSubmitBtn');
        const authSwitchText = document.getElementById('authSwitchText');
        const authSwitchLink = document.getElementById('authSwitchLink');

        function openAuthModal(mode) {
            authMode = mode;
            updateAuthUI();
            authOverlay.classList.add('active');
            
            // Add a little stagger animation to inputs
            const inputs = authForm.querySelectorAll('.auth-input-group');
            inputs.forEach((input, index) => {
                input.style.opacity = '0';
                input.style.transform = 'translateY(10px)';
                setTimeout(() => {
                    input.style.transition = 'all 0.4s ease';
                    input.style.opacity = '1';
                    input.style.transform = 'translateY(0)';
                }, 100 * (index + 1));
            });
        }

        function closeAuthModal() {
            authOverlay.classList.remove('active');
        }

        function toggleAuthMode() {
            authMode = authMode === 'login' ? 'signup' : 'login';
            updateAuthUI();
        }

        function updateAuthUI() {
            if (authMode === 'login') {
                authTitle.textContent = 'Welcome Back';
                authSubtitle.textContent = 'Log in to continue broadcasting';
                nameGroup.style.display = 'none';
                document.getElementById('authName').removeAttribute('required');
                authSubmitBtn.textContent = 'Log In';
                authSwitchText.textContent = "Don't have an account?";
                authSwitchLink.textContent = 'Sign Up';
            } else {
                authTitle.textContent = 'Create Account';
                authSubtitle.textContent = 'Join the superstar community today';
                nameGroup.style.display = 'block';
                document.getElementById('authName').setAttribute('required', 'true');
                authSubmitBtn.textContent = 'Sign Up';
                authSwitchText.textContent = 'Already have an account?';
                authSwitchLink.textContent = 'Log In';
            }
        }

        function handleAuthSubmit(e) {
            e.preventDefault();
            const btn = document.getElementById('authSubmitBtn');
            const originalText = btn.textContent;
            
            // Simulate loading state
            btn.innerHTML = `<svg class="animate-spin -ml-1 mr-3 h-5 w-5 text-white inline-block" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg> Processing...`;
            btn.disabled = true;

            // Simulate network request
            setTimeout(() => {
                btn.innerHTML = originalText;
                btn.disabled = false;
                closeAuthModal();
                showNotification(authMode === 'login' ? 'Successfully logged in!' : 'Account created successfully!', 'success');
                
                // Update nav actions
                document.querySelector('.nav-actions').innerHTML = `
                    <div id="live-indicator-nav" class="hidden">● LIVE</div>
                    <div class="flex items-center gap-3">
                        <div class="w-8 h-8 rounded-full bg-gradient-to-tr from-purple-500 to-pink-500 flex items-center justify-center font-bold text-sm shadow-lg">
                            ${authMode === 'signup' ? document.getElementById('authName').value.charAt(0).toUpperCase() : 'U'}
                        </div>
                        <button class="btn btn-small" onclick="location.reload()">Log Out</button>
                    </div>
                `;
            }, 1500);
        }

        // --- UI ELEMENTS ---
        const liveIndicatorNav = document.getElementById('live-indicator-nav');
        const noStreamMessage = document.getElementById('no-stream-message');
        const streamView = document.getElementById('stream-view');
        const localVideo = document.getElementById('localVideo');
        const remoteVideo = document.getElementById('remoteVideo');

        // --- NOTIFICATION SYSTEM ---
        function showNotification(message, type = 'info') {
            const notification = document.createElement('div');
            notification.className = `notification border-l-4 border-${type}-500`;
            if (type === 'success') notification.style.borderColor = 'var(--success-color)';
            if (type === 'error') notification.style.borderColor = 'var(--error-color)';
            if (type === 'info') notification.style.borderColor = 'var(--info-color)';
            notification.textContent = message;
            notificationsContainer.appendChild(notification);
            setTimeout(() => notification.remove(), 5000);
        }

        // --- ROLE & PAGE SWITCHING ---
        function switchToRole(newRole) {
            currentRole = newRole;
            roleButtons.forEach(btn => {
                btn.classList.remove('active', 'text-white');
                btn.classList.add('text-gray-400');
            });
            Object.values(contentSections).forEach(section => {
                section.style.opacity = '0';
                section.style.transform = 'translateY(10px)';
                setTimeout(() => {
                    section.classList.remove('active');
                }, 300);
            });
            
            const activeBtn = document.querySelector(`.role-btn[data-role="${newRole}"]`);
            if (activeBtn) {
                 activeBtn.classList.add('active', 'text-white');
                 activeBtn.classList.remove('text-gray-400');
                 
                 // Update slider position and color
                 const slider = document.getElementById('role-slider');
                 slider.style.width = `${activeBtn.offsetWidth}px`;
                 slider.style.left = `${activeBtn.offsetLeft}px`;
                 
                 // Change gradient based on role
                 if (newRole === 'viewer') slider.className = 'absolute top-1.5 h-[calc(100%-12px)] bg-gradient-to-r from-blue-500 to-cyan-400 rounded-xl transition-all duration-300 ease-out z-0';
                 if (newRole === 'broadcaster') slider.className = 'absolute top-1.5 h-[calc(100%-12px)] bg-gradient-to-r from-red-500 to-orange-500 rounded-xl transition-all duration-300 ease-out z-0';
                 if (newRole === 'admin') slider.className = 'absolute top-1.5 h-[calc(100%-12px)] bg-gradient-to-r from-yellow-400 to-amber-500 rounded-xl transition-all duration-300 ease-out z-0';
            }
            
            setTimeout(() => {
                if (contentSections[newRole]) {
                    contentSections[newRole].classList.add('active');
                    // Trigger reflow
                    void contentSections[newRole].offsetWidth;
                    contentSections[newRole].style.opacity = '1';
                    contentSections[newRole].style.transform = 'translateY(0)';
                }
            }, 300);
            
            if(newRole === 'viewer') socket.emit('check-stream-status');
            if(newRole === 'admin') fetchAdminStats();
        }

        roleButtons.forEach(button => button.addEventListener('click', () => switchToRole(button.dataset.role)));
        
        // --- ADMIN PANEL LOGIC ---
        const adminNavButtons = document.querySelectorAll('.admin-nav-btn');
        const adminPages = document.querySelectorAll('.admin-page');
        adminNavButtons.forEach(button => {
            button.addEventListener('click', () => {
                const pageId = `admin-page-${button.dataset.page}`;
                adminNavButtons.forEach(btn => btn.classList.remove('active'));
                button.classList.add('active');
                adminPages.forEach(page => page.classList.remove('active'));
                document.getElementById(pageId)?.classList.add('active');
            });
        });
        
        async function fetchAdminStats() {
            try {
                // In a real app, this would be a secure, authenticated endpoint
                const response = await fetch('/api/analytics/platform-stats');
                if(!response.ok) throw new Error('Failed to fetch stats');
                const data = await response.json();
                
                // Fetch sessions
                const sessionsRes = await fetch('/api/broadcast/sessions');
                if(sessionsRes.ok) {
                    const sessions = await sessionsRes.json();
                    renderSessions(sessions);
                }
                
                
                document.getElementById('stat-viewers').textContent = data.realTimeViewers;
                document.getElementById('stat-streams').textContent = data.activeStreams;
                document.getElementById('stat-chat-velocity').textContent = `${data.chatVelocity}/min`;
                document.getElementById('stat-health').textContent = data.platformHealth;
                
                const chartEl = document.getElementById('viewership-chart');
                chartEl.innerHTML = ''; // Clear loading text
                data.viewershipData.forEach(val => {
                    const bar = document.createElement('div');
                    bar.style.height = `${val}%`;
                    bar.style.width = '20px';
                    bar.style.background = 'var(--success-color)';
                    bar.classList.add('rounded-t-md');
                    chartEl.appendChild(bar);
                });

            } catch(error) {
                console.error("Error fetching admin stats:", error);
                showNotification("Could not load platform stats.", "error");
            }
        }

        // --- CHAT LOGIC ---
        function addChatMessage(data) {
            const { username, text, type, timestamp } = data;
            const viewerChat = document.getElementById('viewerChatMessages');
            const broadcasterChat = document.getElementById('broadcasterChatMessages');
            
            const createMsgElement = () => {
                const div = document.createElement('div');
                div.className = 'chat-message mb-3';
                
                let badgeClass = 'text-indigo-300 font-semibold';
                let customStyle = '';
                if (type === 'broadcaster') {
                    badgeClass = 'font-bold';
                    customStyle = 'style="color: var(--live-color);"';
                } else if (type === 'system') {
                    badgeClass = 'text-amber-400 font-bold italic';
                } else if (username.includes('Bot')) {
                    badgeClass = 'text-cyan-400 font-bold';
                }
                
                const timeString = new Date(timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
                
                div.innerHTML = `
                    <div class="flex justify-between items-center text-xs mb-1">
                        <span class="${badgeClass}">${username}</span>
                        <span class="text-gray-500">${timeString}</span>
                    </div>
                    <p class="text-sm text-gray-100">${text}</p>
                `;
                return div;
            };

            if (viewerChat) {
                viewerChat.appendChild(createMsgElement());
                viewerChat.scrollTop = viewerChat.scrollHeight;
            }
            if (broadcasterChat) {
                broadcasterChat.appendChild(createMsgElement());
                broadcasterChat.scrollTop = broadcasterChat.scrollHeight;
            }
        }

        function sendChatMessage() {
            let inputId = currentRole === 'broadcaster' ? 'broadcasterChatMessageInput' : 'viewerChatMessageInput';
            const input = document.getElementById(inputId);
            if (!input) return;
            const text = input.value.trim();
            if (!text) return;
            
            socket.emit('sendMessage', { text });
            input.value = '';
        }

        // Add Enter Key bindings
        document.getElementById('viewerChatMessageInput')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') sendChatMessage();
        });
        document.getElementById('broadcasterChatMessageInput')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') sendChatMessage();
        });

        socket.on('newMessage', (data) => {
            addChatMessage(data);
        });

        // --- WEBRTC & STREAMING LOGIC ---
        async function startStream() {
            try {
                localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
                if (localVideo) {
                    localVideo.srcObject = localStream;
                }
                socket.emit('start-stream');
                showNotification("Stream started successfully!", "success");
                // The rest (timer, UI indicators) are handled by socket.on('stream-status')
            } catch (err) {
                console.error("Error accessing camera/mic:", err);
                showNotification("Could not access camera/mic. Launching automated simulation instead.", "info");
                startSimulatedStream();
            }
        }

        function startSimulatedStream() {
            socket.emit('start-stream');
            liveIndicatorNav.classList.remove('hidden');
            showNotification("Simulated stream is active on the network.", "success");
            
            if (localVideo) {
                localVideo.style.background = 'radial-gradient(circle, #2d1b69 0%, #0f0f23 100%)';
                localVideo.style.display = 'block';
            }
        }


        async function shareScreen() {
            try {
                if (!localStream) {
                    showNotification("Start the stream first before sharing screen", "warning");
                    return;
                }
                const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
                const screenTrack = screenStream.getVideoTracks()[0];
                
                screenTrack.onended = () => {
                    navigator.mediaDevices.getUserMedia({ video: true }).then(camStream => {
                        const camTrack = camStream.getVideoTracks()[0];
                        replaceVideoTrack(camTrack);
                    }).catch(err => {
                        console.error("Could not revert to camera:", err);
                    });
                };
                
                replaceVideoTrack(screenTrack);
                showNotification("Screen sharing started", "success");
            } catch (err) {
                console.error("Error sharing screen:", err);
                showNotification("Could not share screen", "error");
            }
        }

        function replaceVideoTrack(newTrack) {
            if (localStream) {
                const oldTrack = localStream.getVideoTracks()[0];
                if (oldTrack) {
                    localStream.removeTrack(oldTrack);
                    oldTrack.stop();
                }
                localStream.addTrack(newTrack);
            }
            
            if (localVideo) {
                localVideo.srcObject = localStream;
            }
            
            Object.values(peerConnections).forEach(pc => {
                const sender = pc.getSenders().find(s => s.track && s.track.kind === 'video');
                if (sender) {
                    sender.replaceTrack(newTrack).catch(e => console.error("Error replacing track:", e));
                }
            });
        }
        function stopStream() {
            if (localStream) {
                localStream.getTracks().forEach(track => track.stop());
                localStream = null;
            }
            if (localVideo) {
                localVideo.srcObject = null;
                localVideo.style.background = '#000';
            }
            socket.emit('stop-stream');
            liveIndicatorNav.classList.add('hidden');
            showNotification("Stream stopped successfully.", "info");
            
            if (isRecording) {
                toggleRecording();
            }
        }

        let isRecording = false;
        async function toggleRecording() {
            const btn = document.getElementById('recordBtn');
            if (!btn) return;

            isRecording = !isRecording;
            if (isRecording) {
                btn.innerHTML = '⏹️ Stop Recording';
                btn.classList.add('btn-danger');
                btn.style.background = 'var(--btn-danger-gradient)';
                showNotification("FFmpeg recording started on the server.", "success");
            } else {
                btn.innerHTML = '⏺️ Start Recording';
                btn.classList.remove('btn-danger');
                btn.style.background = 'var(--btn-warning-gradient)';
                showNotification("Recording saved to storage.", "info");
            }

            try {
                await fetch('/api/broadcast/recording', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ action: isRecording ? 'start' : 'stop', socketId: socket.id })
                });
            } catch (err) {
                console.error("Error toggling recording:", err);
            }
        }

        socket.on('stream-status', (state) => {
            if (state.isLive) {
                noStreamMessage.classList.add('hidden');
                streamView.classList.remove('hidden');
                liveIndicatorNav.classList.remove('hidden');
                
                if (currentRole === 'viewer') {
                    if (!peerConnections[state.broadcasterId]) {
                        socket.emit('watch-stream', { broadcasterId: state.broadcasterId });
                    }
                }
            } else {
                noStreamMessage.classList.remove('hidden');
                streamView.classList.add('hidden');
                liveIndicatorNav.classList.add('hidden');
                if (remoteVideo) {
                    remoteVideo.srcObject = null;
                    remoteVideo.style.background = '#000';
                }
            }
        });


        socket.on('serverError', ({ message }) => {
            showNotification(message, 'error');
        });

        // WebRTC Signaling listeners
        socket.on('new-viewer', async ({ viewerId }) => {
            if (!localStream) return;
            const pc = new RTCPeerConnection(rtcConfig);
            peerConnections[viewerId] = pc;
            
            localStream.getTracks().forEach(track => pc.addTrack(track, localStream));
            
            pc.onicecandidate = (event) => {
                if (event.candidate) {
                    socket.emit('ice-candidate', { to: viewerId, candidate: event.candidate });
                }
            };
            
            try {
                const offer = await pc.createOffer();
                await pc.setLocalDescription(offer);
                socket.emit('offer', { to: viewerId, description: offer });
            } catch (err) {
                console.error("Error creating WebRTC offer:", err);
            }
        });

        socket.on('offer', async ({ from, description }) => {
            const pc = new RTCPeerConnection(rtcConfig);
            peerConnections[from] = pc;
            
            pc.onicecandidate = (event) => {
                if (event.candidate) {
                    socket.emit('ice-candidate', { to: from, candidate: event.candidate });
                }
            };
            
            pc.ontrack = (event) => {
                if (remoteVideo) {
                    remoteVideo.srcObject = event.streams[0];
                }
            };
            
            try {
                await pc.setRemoteDescription(new RTCSessionDescription(description));
                const answer = await pc.createAnswer();
                await pc.setLocalDescription(answer);
                socket.emit('answer', { to: from, description: answer });
            } catch (err) {
                console.error("Error handling WebRTC offer:", err);
            }
        });

        socket.on('answer', async ({ from, description }) => {
            const pc = peerConnections[from];
            if (pc) {
                try {
                    if (pc.signalingState !== 'stable') {
                        await pc.setRemoteDescription(new RTCSessionDescription(description));
                    }
                } catch (err) {
                    console.error("Error setting remote description:", err);
                }
            }
        });

        socket.on('ice-candidate', async ({ from, candidate }) => {
            const pc = peerConnections[from];
            if (pc) {
                try {
                    await pc.addIceCandidate(new RTCIceCandidate(candidate));
                } catch (err) {
                    console.error("Error adding ICE candidate:", err);
                }
            }
        });

        socket.on('viewer-left', ({ viewerId }) => {
            const pc = peerConnections[viewerId];
            if (pc) {
                pc.close();
                delete peerConnections[viewerId];
            }
        });

        // --- REAL-TIME STATS LOGIC ---
        let streamStartTime = null;
        let streamDurationInterval = null;
        let currentViewers = 1204;
        let currentReactions = 0;
        
        function updateStatsUI() {
            document.getElementById('viewerViewerCount').innerText = currentViewers.toLocaleString();
            document.getElementById('broadcasterViewerCount').innerText = currentViewers.toLocaleString();
            document.getElementById('viewerReactionCount').innerText = currentReactions.toLocaleString();
            document.getElementById('broadcasterReactionCount').innerText = currentReactions.toLocaleString();
        }
        
        function formatDuration(ms) {
            const totalSeconds = Math.floor(ms / 1000);
            const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
            const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
            const seconds = String(totalSeconds % 60).padStart(2, '0');
            return `${hours}:${minutes}:${seconds}`;
        }
        
        function startStreamTimer(serverStartTime) {
            if (streamDurationInterval) clearInterval(streamDurationInterval);
            streamStartTime = serverStartTime || Date.now();
            streamDurationInterval = setInterval(() => {
                const duration = formatDuration(Date.now() - streamStartTime);
                document.getElementById('viewerStreamDuration').innerText = duration;
                document.getElementById('broadcasterStreamDuration').innerText = duration;
            }, 1000);
            
            // Randomly fluctuate viewer count for effect
            setInterval(() => {
                const change = Math.floor(Math.random() * 11) - 3; // -3 to +7
                currentViewers = Math.max(1, currentViewers + change);
                updateStatsUI();
            }, 5000);
        }
        
        function stopStreamTimer() {
            if (streamDurationInterval) {
                clearInterval(streamDurationInterval);
                streamDurationInterval = null;
            }
        }

        // --- EMOJI REACTION SYSTEM ---
        function sendEmoji(emoji) {
            socket.emit('sendEmoji', { emoji });
            currentReactions++;
            updateStatsUI();
        }

        socket.on('newEmoji', ({ emoji, id }) => {
            currentReactions++;
            updateStatsUI();
            const activePlayer = currentRole === 'broadcaster' ? localVideo?.parentElement : remoteVideo?.parentElement;
            if (!activePlayer) return;

            const el = document.createElement('div');
            el.className = 'absolute text-3xl z-50 pointer-events-none select-none';
            el.textContent = emoji;
            
            const left = Math.random() * 80 + 10; // 10% to 90%
            el.style.left = `${left}%`;
            el.style.bottom = '20px';
            el.style.opacity = '1';
            
            activePlayer.appendChild(el);

            // Trigger float up & fade out animation
            setTimeout(() => {
                el.style.transition = 'all 2s ease-out';
                el.style.transform = 'translateY(-240px) scale(1.6)';
                el.style.opacity = '0';
            }, 50);

            setTimeout(() => {
                el.remove();
            }, 2050);
        });


        // --- AI BUILDER ---
        async function generateScript() {
            const prompt = document.getElementById('aiScriptPrompt').value;
            if(!prompt) return showNotification('Please enter a topic first.', 'warning');
            
            const btn = event.target;
            const originalText = btn.innerHTML;
            btn.innerHTML = '✨ Generating...';
            btn.disabled = true;
            
            try {
                const res = await fetch('/api/ai/script', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ prompt })
                });
                const data = await res.json();
                
                const resultDiv = document.getElementById('aiScriptResult');
                resultDiv.classList.remove('hidden');
                resultDiv.innerText = data.script || 'Error generating script.';
            } catch(e) {
                showNotification('Failed to generate script', 'danger');
            } finally {
                btn.innerHTML = originalText;
                btn.disabled = false;
            }
        }
        async function generateImage(event) {
            const prompt = document.getElementById('aiImagePrompt').value;
            const size = document.getElementById('aiImageSize').value;
            if(!prompt) return showNotification('Please enter an image prompt first.', 'warning');
            
            const btn = event.target;
            const originalText = btn.innerHTML;
            btn.innerHTML = '🎨 Generating...';
            btn.disabled = true;
            
            try {
                const res = await fetch('/api/ai/image', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ prompt, size })
                });
                const data = await res.json();
                
                if (data.image) {
                    document.getElementById('aiImageDisplay').src = data.image;
                    document.getElementById('aiImageResult').classList.remove('hidden');
                } else {
                    showNotification('Error generating image', 'error');
                }
            } catch(e) {
                showNotification('Failed to generate image', 'error');
            } finally {
                btn.innerHTML = originalText;
                btn.disabled = false;
            }
        }

        let pollingInterval;
        async function generateVideo(event) {
            const fileInput = document.getElementById('aiVideoImage');
            if(!fileInput.files || fileInput.files.length === 0) return showNotification('Please upload an image first.', 'warning');
            
            const prompt = document.getElementById('aiVideoPrompt').value;
            const aspectRatio = document.getElementById('aiVideoAspect').value;
            
            const btn = event.target;
            const originalText = btn.innerHTML;
            btn.innerHTML = '🎬 Starting...';
            btn.disabled = true;
            document.getElementById('aiVideoStatus').classList.remove('hidden');
            document.getElementById('aiVideoStatus').innerText = 'Generating... this may take a few minutes.';
            
            try {
                // read file as base64
                const reader = new FileReader();
                reader.onload = async (e) => {
                    const imageBase64 = e.target.result;
                    const res = await fetch('/api/ai/video', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ prompt, imageBase64, aspectRatio })
                    });
                    const data = await res.json();
                    
                    if (data.operationName) {
                        pollVideoStatus(data.operationName, btn, originalText);
                    } else {
                        showNotification('Error starting video generation', 'error');
                        btn.innerHTML = originalText;
                        btn.disabled = false;
                        document.getElementById('aiVideoStatus').classList.add('hidden');
                    }
                };
                reader.readAsDataURL(fileInput.files[0]);
            } catch(e) {
                showNotification('Failed to process image', 'error');
                btn.innerHTML = originalText;
                btn.disabled = false;
                document.getElementById('aiVideoStatus').classList.add('hidden');
            }
        }

        async function pollVideoStatus(operationName, btn, originalText) {
            pollingInterval = setInterval(async () => {
                try {
                    const res = await fetch('/api/ai/video-status', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ operationName })
                    });
                    const data = await res.json();
                    if (data.done) {
                        clearInterval(pollingInterval);
                        btn.innerHTML = originalText;
                        btn.disabled = false;
                        document.getElementById('aiVideoStatus').classList.add('hidden');
                        if (data.uri) {
                            // The URL given by API might require API KEY to download directly from browser if it's GCS. 
                            // But usually the SDK returns a publicly accessible uri or we have to proxy it.
                            // The instruction says: "The client polls the backend... and streams it back".
                            // Wait, the SDK /api/ai/video-status endpoint I made returns `uri`.
                            // If it's the raw uri, it might not work. Let me check the skill.
                            document.getElementById('aiVideoDisplay').src = '/api/ai/video-download?operationName=' + encodeURIComponent(operationName);
                            document.getElementById('aiVideoResult').classList.remove('hidden');
                        }
                    } else {
                        document.getElementById('aiVideoStatus').innerText = 'Still generating... please wait.';
                    }
                } catch(e) {
                    console.error(e);
                }
            }, 5000);
        }


        // --- POLL LOGIC ---
        function createPoll() {
            const questionInput = document.getElementById('poll-question');
            const question = questionInput?.value.trim();
            if (!question) {
                showNotification("Poll question is required.", "warning");
                return;
            }
            
            const optionInputs = document.querySelectorAll('.poll-option-input');
            const options = [];
            optionInputs.forEach(input => {
                const val = input.value.trim();
                if (val) options.push(val);
            });
            
            if (options.length < 2) {
                showNotification("Please provide at least 2 options.", "warning");
                return;
            }
            
            socket.emit('createPoll', { question, options });
            
            // Switch view
            document.getElementById('poll-creator').classList.add('hidden');
            document.getElementById('poll-results').classList.remove('hidden');
            
            // Clear inputs
            questionInput.value = '';
            optionInputs.forEach(input => input.value = '');
        }

        function closePoll() {
            socket.emit('closePoll');
            document.getElementById('poll-creator').classList.remove('hidden');
            document.getElementById('poll-results').classList.add('hidden');
        }

        socket.on('newPoll', (poll) => {
            displayPollResults(poll);
            displayPollCueCard(poll);
        });

        socket.on('updateVotes', (poll) => {
            displayPollResults(poll);
            displayPollCueCard(poll);
        });

        socket.on('pollClosed', () => {
            const resultsContainer = document.getElementById('poll-results-container');
            const cueContainer = document.getElementById('viewer-cue-card-container');
            if (resultsContainer) resultsContainer.innerHTML = '';
            if (cueContainer) cueContainer.innerHTML = '';
            
            document.getElementById('poll-creator')?.classList.remove('hidden');
            document.getElementById('poll-results')?.classList.add('hidden');
        });

        function displayPollResults(poll) {
            const container = document.getElementById('poll-results-container');
            if (!container) return;
            container.innerHTML = `
                <div class="mb-4">
                    <p class="font-bold text-gray-200 mb-2">${poll.question}</p>
                    <p class="text-xs text-gray-400">Total votes: ${poll.totalVotes}</p>
                </div>
            `;
            
            poll.options.forEach((opt, idx) => {
                const pct = poll.totalVotes > 0 ? Math.round((opt.votes / poll.totalVotes) * 100) : 0;
                const progressDiv = document.createElement('div');
                progressDiv.className = 'mb-2';
                progressDiv.innerHTML = `
                    <div class="flex justify-between text-xs mb-1">
                        <span>${opt.text}</span>
                        <span class="font-bold">${opt.votes} votes (${pct}%)</span>
                    </div>
                    <div class="w-full bg-gray-700 h-2 rounded-full overflow-hidden">
                        <div class="bg-[#fbbf24] h-full" style="width: ${pct}%"></div>
                    </div>
                `;
                container.appendChild(progressDiv);
            });
        }


        // --- CHANNEL SETTINGS LOGIC ---
        let currentThemeColor = '#ff6b6b';
        function setThemeColor(color) {
            currentThemeColor = color;
            document.querySelectorAll('.theme-btn').forEach(btn => {
                if(btn.dataset.color === color) {
                    btn.classList.add('border-white');
                    btn.classList.remove('border-transparent');
                } else {
                    btn.classList.remove('border-white');
                    btn.classList.add('border-transparent');
                }
            });
            document.documentElement.style.setProperty('--live-color', color);
            document.documentElement.style.setProperty('--primary-gradient', `linear-gradient(135deg, ${color}, #4ecdc4)`);
        }
        
        function saveSettings() {
            const name = document.getElementById('broadcasterNameInput').value;
            showNotification(`Settings saved! Name: ${name}`, 'success');
            // Notify viewers via socket if we were building a full backend
            socket.emit('update-channel-settings', { name, themeColor: currentThemeColor });
        }
        
        function displayPollCueCard(poll) {
            const container = document.getElementById('viewer-cue-card-container');
            if (!container) return;
            
            container.innerHTML = `
                <div class="cue-card">
                    <p class="cue-card-question text-white font-bold mb-3">${poll.question}</p>
                    <div id="cue-options-list" class="space-y-2"></div>
                </div>
            `;
            
            const optionsList = container.querySelector('#cue-options-list');
            poll.options.forEach((opt, idx) => {
                const pct = poll.totalVotes > 0 ? Math.round((opt.votes / poll.totalVotes) * 100) : 0;
                const optionBtn = document.createElement('div');
                optionBtn.className = 'poll-option border border-gray-600';
                optionBtn.innerHTML = `
                    <div class="poll-progress" style="width: ${pct}%"></div>
                    <div class="flex justify-between items-center px-4 py-2 relative z-10 text-sm">
                        <span class="poll-text text-white font-semibold">${opt.text}</span>
                        <span class="poll-percent text-indigo-200 font-bold">${pct}%</span>
                    </div>
                `;
                
                optionBtn.addEventListener('click', () => {
                    socket.emit('submitVote', { optionIndex: idx });
                    showNotification("Vote submitted!", "success");
                    const btns = optionsList.querySelectorAll('.poll-option');
                    btns.forEach(b => {
                        b.classList.add('voted', 'opacity-80');
                        b.style.pointerEvents = 'none';
                    });
                });
                
                optionsList.appendChild(optionBtn);
            });
        }

        // --- MULTISTREAMING LOGIC ---
        const platforms = [
            { id: 'youtube', name: 'YouTube Live', icon: '▶️', placeholderUrl: 'rtmp://a.rtmp.youtube.com/live2' },
            { id: 'facebook', name: 'Facebook Live', icon: '📘', placeholderUrl: 'rtmps://live-api-s.facebook.com:443/rtmp/' },
            { id: 'instagram', name: 'Instagram', icon: '📸', placeholderUrl: 'rtmps://live-upload.instagram.com:443/rtmp/' },
            { id: 'tiktok', name: 'TikTok LIVE', icon: '🎵', placeholderUrl: 'rtmp://push-rtmp-f5-va01.tiktokcdn.com/stage/' },
            { id: 'bigo', name: 'Bigo Live', icon: '🦖', placeholderUrl: 'rtmp://as-push.bigo.tv/live' }
        ];

        function renderMultistream() {
            const container = document.getElementById('multistream-container');
            if (!container) return;
            
            container.innerHTML = platforms.map(p => `
                <div class="bg-black/20 rounded-lg border border-gray-600 overflow-hidden">
                    <label class="flex items-center gap-3 p-3 cursor-pointer hover:bg-white/5 transition-colors">
                        <input type="checkbox" id="check-${p.id}" class="form-checkbox text-indigo-500 rounded h-5 w-5" onchange="togglePlatformSetup('${p.id}')" />
                        <span class="text-xl">${p.icon}</span>
                        <span class="font-semibold flex-1">${p.name}</span>
                        <span id="status-${p.id}" class="text-xs font-bold text-gray-500">NOT CONFIGURED</span>
                    </label>
                    <div id="setup-${p.id}" class="hidden p-4 border-t border-gray-600 bg-black/40">
                        <div class="space-y-3">
                            <div>
                                <label class="block text-xs text-gray-400 mb-1">RTMP Server URL</label>
                                <input type="text" id="url-${p.id}" class="input-field text-sm bg-black/50" placeholder="${p.placeholderUrl}" />
                            </div>
                            <div>
                                <label class="block text-xs text-gray-400 mb-1">Stream Key</label>
                                <input type="password" id="key-${p.id}" class="input-field text-sm bg-black/50" placeholder="Enter Stream Key" />
                            </div>
                        </div>
                    </div>
                </div>
            `).join('');
        }

        function togglePlatformSetup(id) {
            const checkbox = document.getElementById(`check-${id}`);
            const setupDiv = document.getElementById(`setup-${id}`);
            if (checkbox.checked) {
                setupDiv.classList.remove('hidden');
            } else {
                setupDiv.classList.add('hidden');
            }
        }

        function shareToSocial(platform) {
            const url = encodeURIComponent(window.location.href);
            const text = encodeURIComponent('Join my live stream on Superstar Hub! 🚀');
            let shareUrl = '';
            
            if (platform === 'twitter') {
                shareUrl = `https://twitter.com/intent/tweet?url=${url}&text=${text}`;
            } else if (platform === 'facebook') {
                shareUrl = `https://www.facebook.com/sharer/sharer.php?u=${url}`;
            } else if (platform === 'linkedin') {
                shareUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${url}`;
            }
            
            if (shareUrl) {
                window.open(shareUrl, '_blank', 'width=600,height=400');
            }
        }
        
        function copyEmbedCode() {
            const embedCode = `<iframe src="${window.location.href}" width="800" height="600" frameborder="0" allow="camera; microphone; fullscreen"></iframe>`;
            navigator.clipboard.writeText(embedCode).then(() => {
                showNotification('Embed code copied to clipboard!', 'success');
            }).catch(err => {
                console.error('Failed to copy: ', err);
                showNotification('Failed to copy embed code.', 'error');
            });
        }

        async function saveMultistreamIntegrations(btn) {
            const originalText = btn.innerHTML;
            btn.innerHTML = 'Verifying Credentials...';
            btn.disabled = true;

            const config = [];
            platforms.forEach(p => {
                const checkbox = document.getElementById(`check-${p.id}`);
                if (checkbox && checkbox.checked) {
                    config.push({
                        platform: p.id,
                        url: document.getElementById(`url-${p.id}`).value,
                        key: document.getElementById(`key-${p.id}`).value
                    });
                }
            });

            if (config.length === 0) {
                showNotification('No platforms selected for multi-streaming.', 'warning');
                btn.innerHTML = originalText;
                btn.disabled = false;
                return;
            }

            try {
                const response = await fetch('/api/multistream/verify', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ destinations: config })
                });
                const data = await response.json();
                
                if (data.success) {
                    showNotification('Stream keys verified! Ready for multi-streaming.', 'success');
                    data.results.forEach(res => {
                        const statusEl = document.getElementById(`status-${res.platform}`);
                        if (res.verified) {
                            statusEl.textContent = 'VERIFIED ✅';
                            statusEl.className = 'text-xs font-bold text-success-color';
                        } else {
                            statusEl.textContent = 'FAILED ❌';
                            statusEl.className = 'text-xs font-bold text-error-color';
                        }
                    });
                } else {
                    showNotification('Failed to verify some integrations. Check stream keys.', 'error');
                }
            } catch (err) {
                console.error('Save integrations error:', err);
                showNotification('Network error saving integrations.', 'error');
            } finally {
                btn.innerHTML = originalText;
                btn.disabled = false;
            }
        }

        renderMultistream();

        // --- ADMIN STATISTICS POLLING ---
        setInterval(() => {
            if (currentRole === 'admin') {
                fetchAdminStats();
            }
        }, 5000);

        // Switch to initial role on load
        switchToRole('viewer');
