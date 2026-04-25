/**
 * 微信公众号 API 中转代理服务
 * 
 * 部署在轻量服务器上，代为调用微信公众号 API
 * 本地电脑通过此服务间接与微信通信，无需本地IP加入白名单
 * 
 * @author Your Name
 * @version 1.0.0
 */

const express = require('express');
const axios = require('axios');
const path = require('path');
const config = require('./config');

const app = express();
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// 创建配置好 UTF-8 编码的 axios 实例（用于微信公众号 API）
const wechatAxios = axios.create({
  headers: {
    'Content-Type': 'application/json; charset=utf-8'
  }
});

// ==================== Token 管理 ====================

let tokenCache = {
  access_token: null,
  expiresAt: 0,
};

// 获取 access_token（带缓存）
async function getAccessToken() {
  const now = Date.now();
  // 提前 5 分钟刷新，避免边界问题
  if (tokenCache.access_token && tokenCache.expiresAt > now + 300000) {
    return tokenCache.access_token;
  }

  try {
    const url = `https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=${config.APP_ID}&secret=${config.APP_SECRET}`;
    const res = await wechatAxios.get(url);
    const data = res.data;

    if (data.errcode) {
      throw new Error(`获取 access_token 失败: [${data.errcode}] ${data.errmsg}`);
    }

    tokenCache.access_token = data.access_token;
    tokenCache.expiresAt = now + data.expires_in * 1000;
    console.log(`[Token] 获取成功，有效期至 ${new Date(tokenCache.expiresAt).toLocaleString()}`);
    return data.access_token;
  } catch (err) {
    console.error('[Token] 获取失败:', err.message);
    throw err;
  }
}

// ==================== 认证中间件 ====================

function authMiddleware(req, res, next) {
  const apiKey = req.headers['x-api-key'];
  if (!apiKey || apiKey !== config.API_KEY) {
    return res.status(401).json({ success: false, error: '认证失败：API Key 无效' });
  }
  next();
}

// 所有业务接口都需要认证
app.use('/api', authMiddleware);

// ==================== 路由 ====================

// 健康检查（不需要认证）
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    time: new Date().toISOString(),
    tokenCached: !!tokenCache.access_token,
  });
});

/**
 * POST /api/draft/add
 * 新建草稿
 * Body: { articles: [{ title, content, thumb_media_id, author, digest, content_source_url, need_open_comment, only_fans_can_comment }] }
 */
app.post('/api/draft/add', async (req, res) => {
  try {
    const token = await getAccessToken();
    const url = `https://api.weixin.qq.com/cgi-bin/draft/add?access_token=${token}`;
    const result = await wechatAxios.post(url, req.body);
    res.json(result.data);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/draft/list
 * 获取草稿列表
 * Query: offset, count, no_content
 */
app.get('/api/draft/list', async (req, res) => {
  try {
    const token = await getAccessToken();
    const offset = req.query.offset || 0;
    const count = req.query.count || 20;
    const noContent = req.query.no_content || 0;
    const url = `https://api.weixin.qq.com/cgi-bin/draft/batchget?access_token=${token}`;
    const result = await wechatAxios.post(url, {
      offset: Number(offset),
      count: Number(count),
      no_content: Number(noContent),
    });
    res.json(result.data);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/draft/delete
 * 删除草稿
 * Body: { media_id }
 */
app.post('/api/draft/delete', async (req, res) => {
  try {
    const token = await getAccessToken();
    const url = `https://api.weixin.qq.com/cgi-bin/draft/delete?access_token=${token}`;
    const result = await wechatAxios.post(url, req.body);
    res.json(result.data);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/freepublish/submit
 * 发布草稿
 * Body: { media_id }
 */
app.post('/api/freepublish/submit', async (req, res) => {
  try {
    const token = await getAccessToken();
    const url = `https://api.weixin.qq.com/cgi-bin/freepublish/submit?access_token=${token}`;
    const result = await wechatAxios.post(url, req.body);
    res.json(result.data);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/freepublish/status
 * 查询发布状态
 * Body: { publish_id }
 */
app.post('/api/freepublish/status', async (req, res) => {
  try {
    const token = await getAccessToken();
    const url = `https://api.weixin.qq.com/cgi-bin/freepublish/get?access_token=${token}`;
    const result = await wechatAxios.post(url, req.body);
    res.json(result.data);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/media/uploadthumb
 * 上传封面图作为永久素材
 * Body: { image_url: "https://example.com/image.jpg" }
 * 返回微信 media_id，可用于创建草稿时的 thumb_media_id
 */
app.post('/api/media/uploadthumb', async (req, res) => {
  try {
    const token = await getAccessToken();
    const { image_url } = req.body;

    if (!image_url) {
      return res.status(400).json({ success: false, error: '缺少 image_url 参数' });
    }

    // 先下载图片
    const imgRes = await axios.get(image_url, { responseType: 'arraybuffer' });
    const buffer = Buffer.from(imgRes.data);
    const contentType = imgRes.headers['content-type'] || 'image/jpeg';
    const ext = contentType.includes('png') ? 'png' : contentType.includes('gif') ? 'gif' : 'jpg';

    // 上传到微信永久素材（封面图类型为 thumb）
    const FormData = require('form-data');
    const formData = new FormData();
    formData.append('media', buffer, {
      filename: `thumb.${ext}`,
      contentType: contentType,
    });

    const uploadUrl = `https://api.weixin.qq.com/cgi-bin/material/add_material?access_token=${token}&type=thumb`;
    const uploadRes = await axios.post(uploadUrl, formData, {
      headers: formData.getHeaders(),
    });

    res.json(uploadRes.data);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/media/uploadimage
 * 上传图片（通过 URL 下载后上传到微信）
 * Body: { image_url: "https://example.com/image.jpg" }
 * 返回微信图片 URL，可直接在文章正文中使用
 */
app.post('/api/media/uploadimage', async (req, res) => {
  try {
    const token = await getAccessToken();
    const { image_url } = req.body;

    if (!image_url) {
      return res.status(400).json({ success: false, error: '缺少 image_url 参数' });
    }

    // 先下载图片
    const imgRes = await axios.get(image_url, { responseType: 'arraybuffer' });
    const buffer = Buffer.from(imgRes.data);
    const contentType = imgRes.headers['content-type'] || 'image/jpeg';
    const ext = contentType.includes('png') ? 'png' : contentType.includes('gif') ? 'gif' : 'jpg';

    // 上传到微信
    const FormData = require('form-data');
    const formData = new FormData();
    formData.append('media', buffer, {
      filename: `image.${ext}`,
      contentType: contentType,
    });

    const uploadUrl = `https://api.weixin.qq.com/cgi-bin/media/uploadimg?access_token=${token}`;
    const uploadRes = await axios.post(uploadUrl, formData, {
      headers: formData.getHeaders(),
    });

    res.json(uploadRes.data);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/token
 * 获取当前缓存的 access_token（调试用）
 */
app.get('/api/token', async (req, res) => {
  try {
    const token = await getAccessToken();
    res.json({ success: true, access_token: token });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==================== 通用微信API转发 ====================

/**
 * POST /api/proxy
 * 通用转发接口，可调用任意微信API
 * Body: { path: "/cgi-bin/xxx", method: "GET"|"POST", data: {} }
 */
app.post('/api/proxy', async (req, res) => {
  try {
    const token = await getAccessToken();
    const { path: apiPath, method = 'POST', data = {} } = req.body;

    if (!apiPath) {
      return res.status(400).json({ success: false, error: '缺少 path 参数' });
    }

    const separator = apiPath.includes('?') ? '&' : '?';
    const url = `https://api.weixin.qq.com${apiPath}${separator}access_token=${token}`;

    let result;
    if (method.toUpperCase() === 'GET') {
      result = await wechatAxios.get(url, { params: data });
    } else {
      result = await wechatAxios.post(url, data);
    }
    res.json(result.data);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==================== 启动服务 ====================

app.listen(config.PORT, '0.0.0.0', () => {
  console.log('='.repeat(50));
  console.log('  微信公众号 API 中转代理服务');
  console.log(`  监听端口: ${config.PORT}`);
  console.log(`  运行时间: ${new Date().toLocaleString()}`);
  console.log('='.repeat(50));
  console.log(`  健康检查: http://localhost:${config.PORT}/health`);
  console.log(`  API 地址:  http://<服务器IP>:${config.PORT}/api/...`);
  console.log('='.repeat(50));

  // 启动时预热一下 token
  getAccessToken().catch(err => {
    console.warn('[启动警告] 预热 access_token 失败:', err.message);
    console.warn('  请检查 config.js 中的 APP_ID 和 APP_SECRET 是否正确');
  });
});
