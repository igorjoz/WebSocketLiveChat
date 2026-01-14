const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// Serve static files from public folder
app.use(express.static(path.join(__dirname, 'public')));

// Store connected users: Map<WebSocket, username>
const users = new Map();

// Broadcast message to all connected clients
function broadcast(data) {
    const message = JSON.stringify(data);
    wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(message);
        }
    });
}

// Send message to specific client
function send(ws, data) {
    if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(data));
    }
}

// Get list of all usernames
function getUserList() {
    return Array.from(users.values());
}

// Format timestamp
function getTimestamp() {
    return new Date().toLocaleTimeString('pl-PL', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    });
}

// WebSocket connection handler
wss.on('connection', (ws) => {
    console.log('New client connected');

    ws.on('message', (rawData) => {
        try {
            const data = JSON.parse(rawData.toString());

            switch (data.type) {
                case 'join':
                    // Register user
                    const username = data.username.trim();
                    if (!username) {
                        send(ws, { type: 'error', message: 'Username is required' });
                        return;
                    }

                    // Check if username is taken
                    if (getUserList().includes(username)) {
                        send(ws, { type: 'error', message: 'Username is already taken' });
                        return;
                    }

                    users.set(ws, username);
                    console.log(`User joined: ${username}`);

                    // Send confirmation to joining user
                    send(ws, { type: 'joined', username });

                    // Send current user list to joining user
                    send(ws, { type: 'userList', users: getUserList() });

                    // Notify all users about new user
                    broadcast({
                        type: 'userJoined',
                        username,
                        timestamp: getTimestamp()
                    });
                    break;

                case 'message':
                    const sender = users.get(ws);
                    if (!sender) {
                        send(ws, { type: 'error', message: 'You must join first' });
                        return;
                    }

                    const text = data.text.trim();
                    if (!text) return;

                    console.log(`Message from ${sender}: ${text}`);

                    // Broadcast message to all users
                    broadcast({
                        type: 'message',
                        username: sender,
                        text,
                        timestamp: getTimestamp()
                    });
                    break;

                default:
                    console.log('Unknown message type:', data.type);
            }
        } catch (error) {
            console.error('Error processing message:', error);
        }
    });

    ws.on('close', () => {
        const username = users.get(ws);
        if (username) {
            users.delete(ws);
            console.log(`User left: ${username}`);

            // Notify all users
            broadcast({
                type: 'userLeft',
                username,
                timestamp: getTimestamp()
            });

            // Send updated user list
            broadcast({
                type: 'userList',
                users: getUserList()
            });
        }
    });

    ws.on('error', (error) => {
        console.error('WebSocket error:', error);
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log('Open multiple browser tabs to test the chat!');
});
