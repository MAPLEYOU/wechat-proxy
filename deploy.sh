#!/bin/bash

# =========================================
# 微信公众号代理服务 - 腾讯云部署脚本
# =========================================

# 配置
SERVER_IP="你的服务器IP"
SERVER_USER="ubuntu"
SSH_KEY="~/.ssh/your_key.pem"
PROJECT_DIR="/home/ubuntu/wechat-proxy"

echo "========================================="
echo "  微信公众号代理服务 - 部署脚本"
echo "========================================="

# 1. 上传代码到服务器
echo "[1/4] 上传代码到服务器..."
rsync -avz --exclude='node_modules' --exclude='.git' \
  -e "ssh -i $SSH_KEY" \
  ./ $SERVER_USER@$SERVER_IP:$PROJECT_DIR/

# 2. 安装依赖
echo "[2/4] 安装依赖..."
ssh -i $SSH_KEY $SERVER_USER@$SERVER_IP "
  cd $PROJECT_DIR
  npm install
"

# 3. 重启服务（使用 pm2）
echo "[3/4] 重启服务..."
ssh -i $SSH_KEY $SERVER_USER@$SERVER_IP "
  cd $PROJECT_DIR
  pm2 restart wechat-proxy || pm2 start server.js --name wechat-proxy
  pm2 save
"

# 4. 检查状态
echo "[4/4] 检查服务状态..."
ssh -i $SSH_KEY $SERVER_USER@$SERVER_IP "pm2 status"

echo "========================================="
echo "  部署完成！"
echo "  健康检查: http://$SERVER_IP:3900/health"
echo "========================================="
