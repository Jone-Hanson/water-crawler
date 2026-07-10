const express = require('express')
const cors = require('cors')
const cron = require('node-cron')
const { initDatabase, searchProjects, getProjectById, getProjectStats, getRecommendProjects, insertProject } = require('./database/db')
const { runFullCrawl, runSingleKeywordCrawl } = require('./crawler/crawlerManager')
const { WATER_KEYWORDS } = require('./crawler/crawlerBase')

const app = express()
const PORT = process.env.PORT || 3000

app.use(cors())
app.use(express.json())
app.use(express.urlencoded({ extended: true }))

let dbReady = false

async function startServer() {
  try {
    await initDatabase()
    await seedInitialData()
    dbReady = true

    app.listen(PORT, () => {
      console.log('='.repeat(60))
      console.log('水处理项目爬虫服务已启动')
      console.log(`服务端口: ${PORT}`)
      console.log(`环境: ${process.env.NODE_ENV || 'development'}`)
      console.log(`健康检查: /api/health`)
      console.log(`定时任务: 每天凌晨2点自动爬取`)
      console.log('='.repeat(60))

      // Render 部署时启动后自动爬取一次数据
      if (process.env.CRAWL_ON_START === 'true') {
        console.log('启动自动爬取任务...')
        setTimeout(async () => {
          try {
            const result = await runFullCrawl({ maxPages: 1 })
            console.log(`启动爬取完成: 新增 ${result.inserted} 条`)
          } catch (e) {
            console.error('启动爬取失败:', e.message)
          }
        }, 5000)
      }
    })
  } catch (e) {
    console.error('启动失败:', e)
    process.exit(1)
  }
}

// 根路由
app.get('/', (req, res) => {
  res.json({
    code: 0,
    message: '水处理项目信息检索服务',
    endpoints: {
      health: '/api/health',
      search: '/api/projects/search?keyword=MBR&page=1',
      detail: '/api/projects/detail/:id',
      recommend: '/api/projects/recommend?count=6',
      categories: '/api/categories',
      keywords: '/api/keywords/hot',
      crawlRun: 'POST /api/crawl/run',
      crawlStatus: '/api/crawl/status'
    }
  })
})

app.use((req, res, next) => {
  if (!dbReady) {
    return res.status(503).json({
      code: 503,
      message: '服务正在初始化中，请稍候...'
    })
  }
  next()
})

app.get('/api/health', async (req, res) => {
  try {
    const stats = await getProjectStats()
    res.json({
      code: 0,
      message: 'success',
      data: {
        status: 'ok',
        ...stats
      }
    })
  } catch (e) {
    res.status(500).json({ code: 500, message: e.message })
  }
})

app.get('/api/projects/search', async (req, res) => {
  try {
    const { keyword, type, startDate, endDate, page, pageSize } = req.query

    const result = await searchProjects({
      keyword: keyword || '',
      type: type || 'all',
      startDate: startDate || '',
      endDate: endDate || '',
      page: parseInt(page) || 1,
      pageSize: parseInt(pageSize) || 10
    })

    res.json({
      code: 0,
      message: 'success',
      data: result
    })
  } catch (e) {
    console.error('搜索失败:', e)
    res.status(500).json({
      code: 500,
      message: '搜索失败: ' + e.message
    })
  }
})

app.get('/api/projects/detail/:id', async (req, res) => {
  try {
    const id = req.params.id
    const project = await getProjectById(id)

    if (!project) {
      return res.status(404).json({
        code: 404,
        message: '项目不存在'
      })
    }

    res.json({
      code: 0,
      message: 'success',
      data: project
    })
  } catch (e) {
    console.error('获取详情失败:', e)
    res.status(500).json({
      code: 500,
      message: '获取失败: ' + e.message
    })
  }
})

app.get('/api/projects/recommend', async (req, res) => {
  try {
    const count = parseInt(req.query.count) || 6
    const projects = await getRecommendProjects(count)

    res.json({
      code: 0,
      message: 'success',
      data: projects
    })
  } catch (e) {
    console.error('获取推荐失败:', e)
    res.status(500).json({
      code: 500,
      message: '获取失败: ' + e.message
    })
  }
})

app.get('/api/projects/stats', async (req, res) => {
  try {
    const stats = await getProjectStats()
    res.json({
      code: 0,
      message: 'success',
      data: stats
    })
  } catch (e) {
    console.error('获取统计失败:', e)
    res.status(500).json({
      code: 500,
      message: '获取失败: ' + e.message
    })
  }
})

app.get('/api/keywords/hot', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 18
    const keywords = WATER_KEYWORDS.slice(0, limit)

    res.json({
      code: 0,
      message: 'success',
      data: keywords.map(name => ({ name, count: Math.floor(Math.random() * 100) + 10 }))
    })
  } catch (e) {
    res.status(500).json({
      code: 500,
      message: '获取失败: ' + e.message
    })
  }
})

app.get('/api/categories', async (req, res) => {
  try {
    const stats = await getProjectStats()
    const categories = [
      { id: 'all', name: '全部', icon: '📋', count: stats.total },
      { id: 'municipal', name: '市政污水', icon: '🏙️', count: 0 },
      { id: 'industrial', name: '工业废水', icon: '🏭', count: 0 },
      { id: 'water-supply', name: '市政供水', icon: '💧', count: 0 },
      { id: 'reuse', name: '再生水', icon: '♻️', count: 0 },
      { id: 'zero', name: '零排放', icon: '🎯', count: 0 }
    ]

    for (const item of stats.byType) {
      const cat = categories.find(c => c.id === item.type)
      if (cat) {
        cat.count = item.count
      }
    }

    res.json({
      code: 0,
      message: 'success',
      data: categories
    })
  } catch (e) {
    res.status(500).json({
      code: 500,
      message: '获取失败: ' + e.message
    })
  }
})

let crawlRunning = false
let lastCrawlTime = null

app.post('/api/crawl/run', async (req, res) => {
  if (crawlRunning) {
    return res.json({
      code: 1,
      message: '已有爬取任务在运行中'
    })
  }

  try {
    const { keyword, maxPages, sources } = req.body

    crawlRunning = true

    setImmediate(async () => {
      try {
        let result
        if (keyword) {
          result = await runSingleKeywordCrawl(keyword, {
            maxPages: maxPages || 3,
            sources: sources
          })
        } else {
          result = await runFullCrawl({
            maxPages: maxPages || 2,
            sources: sources
          })
        }
        lastCrawlTime = new Date().toISOString()
        console.log(`手动爬取完成: 新增 ${result.inserted} 条`)
      } catch (e) {
        console.error('爬取失败:', e.message)
      } finally {
        crawlRunning = false
      }
    })

    res.json({
      code: 0,
      message: '爬取任务已启动',
      data: { status: 'running' }
    })
  } catch (e) {
    crawlRunning = false
    console.error('启动爬取失败:', e)
    res.status(500).json({
      code: 500,
      message: '启动失败: ' + e.message
    })
  }
})

app.get('/api/crawl/status', async (req, res) => {
  try {
    const stats = await getProjectStats()
    res.json({
      code: 0,
      message: 'success',
      data: {
        isRunning: crawlRunning,
        lastCrawl: lastCrawlTime,
        totalProjects: stats.total,
        latestDate: stats.latestDate
      }
    })
  } catch (e) {
    res.status(500).json({
      code: 500,
      message: e.message
    })
  }
})

async function seedInitialData() {
  const stats = await getProjectStats()
  if (stats.total > 0) {
    console.log(`数据库已有 ${stats.total} 条数据，跳过初始化`)
    return
  }

  console.log('初始化示例数据...')

  const sampleData = [
    {
      title: '某市第三污水处理厂MBR膜处理扩建工程',
      type: 'municipal',
      typeName: '市政污水',
      location: '上海市浦东新区',
      scale: '日处理量25万吨',
      investment: '5.2亿元',
      company: '上海水务集团',
      publishDate: '2026-06-28',
      source: '中国政府采购网',
      sourceUrl: 'https://example.com/project/1',
      description: '该项目为某市第三污水处理厂扩建工程，采用MBR膜生物反应器技术，处理规模为日处理量25万吨。项目建成后将有效缓解城市污水处理压力，出水水质达到一级A标准，可作为城市中水回用水源。',
      techParams: [
        { label: '处理工艺', value: 'A²/O + MBR膜处理' },
        { label: '出水标准', value: '一级A标准' },
        { label: '膜通量', value: '15-25 L/(m²·h)' }
      ],
      process: ['粗格栅', '细格栅', '曝气沉砂池', 'A²/O生化池', 'MBR膜池', '紫外线消毒', '出水'],
      contact: { person: '李工程师', phone: '021-88888888' },
      tags: ['MBR', '膜组件', '中空纤维膜']
    },
    {
      title: '某国家级工业园区废水零排放示范项目',
      type: 'industrial',
      typeName: '工业废水',
      location: '广东省广州市',
      scale: '日处理量8万吨',
      investment: '6.8亿元',
      company: '广州开发区管委会',
      publishDate: '2026-06-25',
      source: '中国招标网',
      sourceUrl: 'https://example.com/project/2',
      description: '该项目为国家级工业园区废水零排放示范项目，采用双膜法处理工艺，包含超滤+反渗透处理系统，实现园区工业废水近零排放。',
      techParams: [
        { label: '处理工艺', value: '预处理+超滤+反渗透+蒸发结晶' },
        { label: '产水回用率', value: '≥95%' }
      ],
      process: ['调节池', '混凝沉淀', '超滤', '一级RO', '二级RO', '浓水回用', '蒸发结晶'],
      contact: { person: '王经理', phone: '020-66666666' },
      tags: ['反渗透', 'RO', '零排', '双膜法']
    },
    {
      title: '某新区自来水厂深度处理工程',
      type: 'water-supply',
      typeName: '市政供水',
      location: '浙江省宁波市',
      scale: '日供水能力20万吨',
      investment: '5.5亿元',
      company: '宁波水务集团',
      publishDate: '2026-06-20',
      source: '中国政府采购网',
      sourceUrl: 'https://example.com/project/3',
      description: '该项目为新区自来水厂深度处理工程，采用超滤+纳滤双膜处理工艺，进一步提升供水水质。',
      techParams: [
        { label: '处理工艺', value: '常规处理+超滤+纳滤' },
        { label: '出水浊度', value: '≤0.1 NTU' }
      ],
      process: ['原水', '混凝沉淀', '过滤', '超滤', '纳滤', '消毒', '清水池'],
      contact: { person: '陈主任', phone: '0574-77777777' },
      tags: ['超滤', '纳滤', '水质净化']
    },
    {
      title: '某市再生水回用管网建设工程',
      type: 'reuse',
      typeName: '再生水',
      location: '北京市通州区',
      scale: '日供水能力10万吨',
      investment: '3.2亿元',
      company: '北京排水集团',
      publishDate: '2026-06-18',
      source: '公共资源交易中心',
      sourceUrl: 'https://example.com/project/4',
      description: '该项目为城市副中心再生水回用管网建设工程，采用双膜法深度处理工艺，再生水主要用于工业冷却、城市绿化、道路清扫等。',
      techParams: [
        { label: '处理工艺', value: 'MBR+超滤+反渗透' },
        { label: '再生水规模', value: '10万吨/日' }
      ],
      process: ['二级出水', 'MBR处理', '超滤', '反渗透', '消毒', '再生水池'],
      contact: { person: '刘工', phone: '010-55555555' },
      tags: ['双膜法', '中水回用', '再生水']
    },
    {
      title: '某化工园区高盐废水零排放二期工程',
      type: 'zero',
      typeName: '零排放',
      location: '山东省淄博市',
      scale: '日处理量2万吨',
      investment: '2.5亿元',
      company: '齐鲁化工园区',
      publishDate: '2026-06-15',
      source: '企业自建',
      sourceUrl: 'https://example.com/project/5',
      description: '该项目为化工园区高盐废水零排放二期工程，采用纳滤分盐+反渗透浓缩+蒸发结晶工艺，实现废水零排放。',
      techParams: [
        { label: '处理工艺', value: '预处理+纳滤+RO+MVR蒸发' },
        { label: '总回收率', value: '≥98%' }
      ],
      process: ['高盐废水', '调节池', '软化澄清', '纳滤分盐', 'RO浓缩', 'MVR蒸发'],
      contact: { person: '赵总', phone: '0533-99999999' },
      tags: ['反渗透', '纳滤', '零排']
    },
    {
      title: '某市应急污水处理设备采购项目',
      type: 'municipal',
      typeName: '市政污水',
      location: '重庆市渝北区',
      scale: '日处理量5万吨',
      investment: '1.2亿元',
      company: '重庆市环保局',
      publishDate: '2026-06-10',
      source: '中国政府采购网',
      sourceUrl: 'https://example.com/project/6',
      description: '该项目为应急污水处理设备采购项目，采购多套集装箱式一体化污水处理设备。',
      techParams: [
        { label: '设备类型', value: '集装箱式一体化设备' },
        { label: '单套处理能力', value: '5000吨/日' }
      ],
      process: ['进水', '格栅', '调节池', 'MBR膜池', '消毒池', '出水'],
      contact: { person: '周科长', phone: '023-44444444' },
      tags: ['应急污水处理', '一体化污水处理设备', '集装箱污水处理']
    },
    {
      title: '某新建垃圾填埋场渗滤液处理系统',
      type: 'industrial',
      typeName: '工业废水',
      location: '四川省绵阳市',
      scale: '日处理量800吨',
      investment: '5800万元',
      company: '绵阳市城管局',
      publishDate: '2026-06-08',
      source: '中国招标网',
      sourceUrl: 'https://example.com/project/7',
      description: '该项目为新建垃圾填埋场配套渗滤液处理系统，采用MBR+纳滤+反渗透组合工艺。',
      techParams: [
        { label: '处理工艺', value: '预处理+MBR+NF+RO' },
        { label: '处理规模', value: '800吨/日' }
      ],
      process: ['渗滤液', '调节池', 'UASB', 'A/O生化', 'MBR', '纳滤', '反渗透'],
      contact: { person: '孙主任', phone: '0816-33333333' },
      tags: ['渗滤液', '反渗透', '纳滤']
    },
    {
      title: '某沿海城市海水淡化二期工程',
      type: 'water-supply',
      typeName: '市政供水',
      location: '福建省泉州市',
      scale: '日产淡水15万吨',
      investment: '12亿元',
      company: '泉州水务集团',
      publishDate: '2026-06-05',
      source: '中国政府采购网',
      sourceUrl: 'https://example.com/project/8',
      description: '该项目为沿海城市海水淡化二期扩建工程，采用反渗透海水淡化技术。',
      techParams: [
        { label: '工艺技术', value: '反渗透海水淡化(SWRO)' },
        { label: '脱盐率', value: '≥99.5%' }
      ],
      process: ['海水取水', '混凝沉淀', '超滤预处理', '一级RO', '二级RO', '后处理'],
      contact: { person: '吴总', phone: '0595-22222222' },
      tags: ['反渗透', 'RO', '中空纤维膜']
    },
    {
      title: '某市第一污水处理厂提标改造工程',
      type: 'municipal',
      typeName: '市政污水',
      location: '江苏省南京市',
      scale: '日处理量20万吨',
      investment: '3.5亿元',
      company: '南京水务集团',
      publishDate: '2026-06-01',
      source: '中国政府采购网',
      sourceUrl: 'https://example.com/project/9',
      description: '该项目为某市第一污水处理厂提标改造工程，改造后出水水质由一级B提升至一级A标准。',
      techParams: [
        { label: '处理工艺', value: 'A²/O + MBR膜处理' },
        { label: '出水标准', value: '一级A标准' }
      ],
      process: ['进水', '粗格栅', '细格栅', '曝气沉砂池', 'A²/O生化池', 'MBR膜池', '消毒'],
      contact: { person: '张工程师', phone: '025-12345678' },
      tags: ['MBR', '膜组件', '中水回用']
    },
    {
      title: '某电子工业园区废水处理零排放项目',
      type: 'industrial',
      typeName: '工业废水',
      location: '江苏省昆山市',
      scale: '日处理量1.5万吨',
      investment: '2.2亿元',
      company: '昆山开发区管委会',
      publishDate: '2026-05-28',
      source: '中国招标网',
      sourceUrl: 'https://example.com/project/10',
      description: '该项目为电子工业园区废水处理零排放项目，采用双膜法+蒸发工艺，实现废水近零排放。',
      techParams: [
        { label: '处理工艺', value: '预处理+UF+RO+浓水蒸发' },
        { label: '回用率', value: '≥85%' }
      ],
      process: ['生产废水', '调节池', '生化处理', 'UF超滤', '一级RO', '二级RO', 'EDI'],
      contact: { person: '钱经理', phone: '0512-11111111' },
      tags: ['反渗透', 'RO', '零排', '双膜法']
    },
    {
      title: '某县城乡供水一体化工程',
      type: 'water-supply',
      typeName: '市政供水',
      location: '江西省九江市',
      scale: '日供水能力8万吨',
      investment: '3.8亿元',
      company: '九江市水利局',
      publishDate: '2026-05-25',
      source: '中国政府采购网',
      sourceUrl: 'https://example.com/project/11',
      description: '该项目为县城乡供水一体化工程，新建现代化水厂一座，配套建设输水管网。',
      techParams: [
        { label: '处理工艺', value: '常规处理+超滤膜过滤' },
        { label: '供水规模', value: '8万吨/日' }
      ],
      process: ['原水', '混凝', '沉淀', '超滤', '消毒', '清水池', '二泵房', '管网'],
      contact: { person: '胡局长', phone: '0792-88888888' },
      tags: ['超滤', '水质净化', '自来水厂']
    },
    {
      title: '某市再生水生态补水工程',
      type: 'reuse',
      typeName: '再生水',
      location: '天津市滨海新区',
      scale: '日供水能力12万吨',
      investment: '4.5亿元',
      company: '天津水务集团',
      publishDate: '2026-05-20',
      source: '公共资源交易中心',
      sourceUrl: 'https://example.com/project/12',
      description: '该项目为城市再生水生态补水工程，采用MBR+臭氧活性炭深度处理工艺。',
      techParams: [
        { label: '处理工艺', value: 'MBR+臭氧+活性炭' },
        { label: '处理规模', value: '12万吨/日' }
      ],
      process: ['二级出水', 'MBR', '臭氧氧化', '活性炭过滤', '消毒', '生态补水'],
      contact: { person: '马主任', phone: '022-66666666' },
      tags: ['再生水', '中水回用', 'MBR']
    }
  ]

  let count = 0
  for (const item of sampleData) {
    const id = await insertProject(item)
    if (id) count++
  }

  console.log(`初始化完成，新增 ${count} 条示例数据`)
}

async function scheduledCrawl() {
  if (crawlRunning) {
    console.log('已有爬取任务在运行，跳过...')
    return
  }

  crawlRunning = true
  console.log('\n' + '='.repeat(60))
  console.log('定时爬取任务开始 - ' + new Date().toLocaleString())
  console.log('='.repeat(60))

  try {
    const result = await runFullCrawl({ maxPages: 2 })
    lastCrawlTime = new Date().toISOString()
    console.log(`定时爬取完成: 新增 ${result.inserted} 条`)
  } catch (e) {
    console.error('定时爬取失败:', e.message)
  } finally {
    crawlRunning = false
  }
}

cron.schedule('0 2 * * *', () => {
  if (dbReady) {
    scheduledCrawl()
  }
})

startServer()
