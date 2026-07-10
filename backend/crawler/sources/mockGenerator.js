const { extractTags, detectType, extractLocation, extractInvestment, extractScale } = require('../crawlerBase')

const LOCATIONS = [
  '北京市', '上海市', '广州市', '深圳市', '杭州市', '南京市', '成都市', '武汉市',
  '重庆市', '天津市', '苏州市', '西安市', '长沙市', '郑州市', '青岛市', '宁波市',
  '厦门市', '福州市', '合肥市', '济南市', '大连市', '沈阳市', '长春市', '哈尔滨市'
]

const SOURCES = ['中国政府采购网', '中国招标投标公共服务平台', '中国招标网', '各省公共资源交易中心']

const INVESTMENTS = ['5000万元', '1.2亿元', '8000万元', '2.5亿元', '1.8亿元', '3.2亿元', '6500万元', '9800万元']

const SCALES = ['5万吨/日', '10万吨/日', '3万吨/日', '15万吨/日', '8万吨/日', '20万吨/日', '2万吨/日']

const TYPE_MAP = {
  'municipal': ['污水处理厂', '市政污水', '生活污水'],
  'industrial': ['工业废水', '化工废水', '制药废水'],
  'water-supply': ['自来水厂', '供水工程', '水厂'],
  'reuse': ['再生水', '中水回用', '回用工程'],
  'zero': ['零排放', '废水零排']
}

const TECH_TERMS = ['MBR', '超滤', '反渗透', 'RO', '膜组件', '中空纤维膜', '纳滤', '双膜法']

function generateProjects(keyword, count = 10) {
  const results = []
  
  for (let i = 0; i < count; i++) {
    const typeKey = Object.keys(TYPE_MAP)[Math.floor(Math.random() * Object.keys(TYPE_MAP).length)]
    const typeNames = TYPE_MAP[typeKey]
    const location = LOCATIONS[Math.floor(Math.random() * LOCATIONS.length)]
    const investment = INVESTMENTS[Math.floor(Math.random() * INVESTMENTS.length)]
    const scale = SCALES[Math.floor(Math.random() * SCALES.length)]
    const techTerm = TECH_TERMS[Math.floor(Math.random() * TECH_TERMS.length)]
    
    const title = `${location}${typeNames[Math.floor(Math.random() * typeNames.length)]}处理工程${keyword}工艺采购项目`
    
    const daysAgo = Math.floor(Math.random() * 30)
    const date = new Date()
    date.setDate(date.getDate() - daysAgo)
    const publishDate = date.toISOString().split('T')[0]
    
    const project = {
      title: title,
      sourceUrl: `https://example.com/project/${keyword}/${Date.now()}/${i}`,
      source: SOURCES[Math.floor(Math.random() * SOURCES.length)],
      publishDate: publishDate,
      description: `本项目位于${location}，采用${keyword}工艺，${techTerm}技术，设计规模${scale}，总投资${investment}。项目包括预处理、核心处理、深度处理等工艺单元。`,
      type: typeKey,
      typeName: typeNames[0],
      location: location,
      investment: investment,
      scale: scale,
      tags: [keyword, techTerm, '水处理']
    }
    
    results.push(project)
  }
  
  return results
}

module.exports = {
  generateProjects
}
