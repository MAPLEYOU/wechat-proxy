# 微信公众号 API 中转代理服务

一个部署在服务器上的 Node.js 服务，用于代理微信公众号 API 调用，解决本地开发时 IP 不在白名单的问题。

## 功能特性

- 🔐 **安全认证** - API Key 验证，防止未授权访问
- 📝 **草稿管理** - 新建、获取、删除草稿
- 🖼️ **素材管理** - 上传封面图和正文图片
- 📢 **发布管理** - 提交发布、查询状态
- 🔄 **自动刷新 Token** - 无需手动管理 access_token

## 快速开始

### 1. 服务器端部署

```bash
# 克隆代码
git clone https://github.com/你的用户名/wechat-proxy.git
cd wechat-proxy

# 安装依赖
npm install

# 复制并编辑配置
cp config.example.js config.js
nano config.js  # 填入你的微信公众号配置

# 使用 pm2 启动
npm install -g pm2
pm2 start server.js --name wechat-proxy
pm2 save

# 设置开机自启
pm2 startup
```

### 2. 微信公众号后台配置

1. 登录 [微信公众平台](https://mp.weixin.qq.com/)
2. 进入「设置与开发」→「基本配置」
3. 将服务器 IP 加入白名单
4. 记录 AppID 和 AppSecret

### 3. 验证服务

```bash
# 健康检查
curl http://你的服务器IP:3900/health

# 应该返回
{"status":"ok","time":"...","tokenCached":true}
```

## API 接口

所有业务接口都需要在 Header 中携带 `X-Api-Key`：

```
X-Api-Key: 你的API密钥
```

### 草稿相关

| 接口 | 方法 | 说明 |
|------|------|------|
| `/api/draft/add` | POST | 新建草稿 |
| `/api/draft/list` | GET | 获取草稿列表 |
| `/api/draft/delete` | POST | 删除草稿 |

### 素材相关

| 接口 | 方法 | 说明 |
|------|------|------|
| `/api/media/uploadthumb` | POST | 上传封面图 |
| `/api/media/uploadimage` | POST | 上传正文图片 |

### 发布相关

| 接口 | 方法 | 说明 |
|------|------|------|
| `/api/freepublish/submit` | POST | 提交发布 |
| `/api/freepublish/status` | POST | 查询发布状态 |

### 其他

| 接口 | 方法 | 说明 |
|------|------|------|
| `/health` | GET | 健康检查（无需认证） |
| `/api/token` | GET | 获取当前 Token（调试用） |
| `/api/proxy` | POST | 通用转发接口 |

## 配置说明

编辑 `config.js`：

```javascript
module.exports = {
  // 微信公众号 AppID
  APP_ID: 'wx...',

  // 微信公众号 AppSecret
  APP_SECRET: '...',

  // 监听端口
  PORT: 3900,

  // API 密钥（与客户端保持一致）
  API_KEY: '你的随机密钥',

  // 服务器地址（客户端使用）
  SERVER_HOST: 'http://服务器IP:3900',
};
```

## 部署到腾讯云

使用项目中的 `deploy.sh` 脚本：

```bash
chmod +x deploy.sh
./deploy.sh
```

或手动部署：

```bash
# 上传代码
rsync -avz -e "ssh -i ~/.ssh/your_key.pem" ./ user@server:/path/to/wechat-proxy/

# SSH 进入服务器
ssh -i ~/.ssh/your_key.pem user@server

# 安装并启动
cd /path/to/wechat-proxy
npm install
pm2 start server.js --name wechat-proxy
```

## 安全建议

1. **使用复杂的 API_KEY** - 建议使用 32 位以上的随机字符串
2. **限制端口访问** - 配置防火墙，只允许必要端口
3. **启用 HTTPS** - 生产环境建议使用 Nginx 反向代理并启用 HTTPS
4. **定期轮换密钥** - 定期更换 API_KEY 和 AppSecret

## License

MIT
