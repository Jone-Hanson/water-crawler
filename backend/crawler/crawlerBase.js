const axios = require('axios')
const cheerio = require('cheerio')

async function fetchHTML(url, options = {}) {
  try {
    const headers = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
      'Accept-Encoding': 'gzip, deflate',
      'Connection': 'keep-alive',
      ...options.headers
    }

    const response = await axios.get(url, {
      headers: headers,
      timeout: 30000,
      ...options
    })

    return response.data
  } catch (e) {
    console.error(`抓取失败 [${url}]:`, e.message)
    return null
  }
}

const WATER_KEYWORDS = [
  'MBR', '超滤', '反渗透', 'RO', '膜组件', '中空纤维膜',
  '工业污水厂', '自来水厂', '零排', '中水回用', '应急污水处理',
  '再生水', '纳滤', '一体化污水处理设备', '集装箱污水处理',
  '渗滤液', '双膜法', '水质净化'
]

function extractTags(title, description) {
  const text = (title + ' ' + description).toLowerCase()
  const matchedTags = []

  for (const keyword of WATER_KEYWORDS) {
    if (text.includes(keyword.toLowerCase())) {
      matchedTags.push(keyword)
    }
  }

  return matchedTags.length > 0 ? matchedTags : ['水处理']
}

function detectType(title, description) {
  const text = (title + ' ' + description).toLowerCase()

  if (text.includes('市政污水') || text.includes('污水处理厂') || text.includes('生活污水')) {
    return { type: 'municipal', typeName: '市政污水' }
  } else if (text.includes('工业废水') || text.includes('化工') || text.includes('制药') || text.includes('电子') || text.includes('钢铁')) {
    return { type: 'industrial', typeName: '工业废水' }
  } else if (text.includes('自来水') || text.includes('供水') || text.includes('水厂')) {
    return { type: 'water-supply', typeName: '市政供水' }
  } else if (text.includes('再生水') || text.includes('中水') || text.includes('回用')) {
    return { type: 'reuse', typeName: '再生水' }
  } else if (text.includes('零排放') || text.includes('零排')) {
    return { type: 'zero', typeName: '零排放' }
  }

  return { type: 'municipal', typeName: '市政污水' }
}

function extractLocation(title, description) {
  const text = title + ' ' + description
  const provinces = ['北京', '天津', '河北', '山西', '内蒙古', '辽宁', '吉林', '黑龙江', '上海', '江苏', '浙江', '安徽', '福建', '江西', '山东', '河南', '湖北', '湖南', '广东', '广西', '海南', '重庆', '四川', '贵州', '云南', '西藏', '陕西', '甘肃', '青海', '宁夏', '新疆']

  for (const province of provinces) {
    const pattern = new RegExp(province + '[\\u4e00-\\u9fa5]{1,4}(市|区|县|镇)')
    const match = text.match(pattern)
    if (match) return match[0]
  }

  for (const province of provinces) {
    if (text.includes(province)) return province
  }

  return null
}

function extractInvestment(text) {
  const patterns = [
    /投资[\uFF1A:]?\s*([\d.]+)\s*(亿|亿元)/,
    /(\d+(?:\.\d+)?)\s*亿元/,
    /(\d+(?:\.\d+)?)\s*万元/,
    /预算[\uFF1A:]?\s*([\d.]+)\s*(亿|万元)/
  ]

  for (const pattern of patterns) {
    const match = text.match(pattern)
    if (match) {
      const num = parseFloat(match[1])
      const unit = match[2] || '万元'
      if (unit === '亿') {
        return num + '亿元'
      }
      if (num >= 10000) {
        return (num / 10000).toFixed(2) + '亿元'
      }
      return num + '万元'
    }
  }

  return null
}

function extractScale(text) {
  const patterns = [
    /日处理[\uFF1A:]?\s*([\d.]+)\s*(万吨|吨)/,
    /处理规模[\uFF1A:]?\s*([\d.]+)\s*(万吨|吨)/,
    /供水能力[\uFF1A:]?\s*([\d.]+)\s*(万吨|吨)/,
    /日产[\uFF1A:]?\s*([\d.]+)\s*(万吨|吨)/
  ]

  for (const pattern of patterns) {
    const match = text.match(pattern)
    if (match) {
      return match[1] + match[2] + '/日'
    }
  }

  return null
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

module.exports = {
  fetchHTML,
  cheerio,
  WATER_KEYWORDS,
  extractTags,
  detectType,
  extractLocation,
  extractInvestment,
  extractScale,
  sleep
}
