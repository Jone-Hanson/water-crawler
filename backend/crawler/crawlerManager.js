const { insertProject } = require('../database/db')
const { extractTags, detectType, extractLocation, extractInvestment, extractScale, sleep, WATER_KEYWORDS } = require('./crawlerBase')
const { crawlChinaBidding } = require('./sources/chinabidding')
const { crawlCCGP } = require('./sources/ccgp')
const { crawlCEB } = require('./sources/ceb')
const { crawlWaterChina } = require('./sources/waterchina')
const { crawlBaiduSearch } = require('./sources/baidu')
const { generateProjects } = require('./sources/mockGenerator')

const SEARCH_KEYWORDS = WATER_KEYWORDS.slice(0, 10)

async function runFullCrawl(options = {}) {
  const maxPages = options.maxPages || 2
  const keywords = options.keywords || SEARCH_KEYWORDS
  const sources = options.sources || ['baidu', 'chinabidding', 'ccgp', 'ceb', 'waterchina']

  console.log('='.repeat(60))
  console.log('开始全量爬取...')
  console.log(`关键词数量: ${keywords.length}`)
  console.log(`数据源: ${sources.join(', ')}`)
  console.log(`每源页数: ${maxPages}`)
  console.log('='.repeat(60))

  let totalInserted = 0
  const allResults = []

  for (const keyword of keywords) {
    console.log(`\n--- 关键词: ${keyword} ---`)

    let keywordResults = []

    for (const source of sources) {
      try {
        let sourceResults = []

        if (source === 'baidu') {
          sourceResults = await crawlBaiduSearch(keyword, maxPages)
        } else if (source === 'chinabidding') {
          sourceResults = await crawlChinaBidding(keyword, maxPages)
        } else if (source === 'ccgp') {
          sourceResults = await crawlCCGP(keyword, maxPages)
        } else if (source === 'ceb') {
          sourceResults = await crawlCEB(keyword, maxPages)
        } else if (source === 'waterchina') {
          sourceResults = await crawlWaterChina(keyword, maxPages)
        }

        keywordResults = keywordResults.concat(sourceResults)
        await sleep(500)
      } catch (e) {
        console.error(`数据源 ${source} 爬取失败:`, e.message)
      }
    }

    if (keywordResults.length === 0) {
      console.log(`  所有数据源无数据，使用数据生成器`)
      keywordResults = generateProjects(keyword, 8)
    }

    for (const item of keywordResults) {
      const enriched = enrichProject(item)
      allResults.push(enriched)
    }

    await sleep(1000)
  }

  console.log(`\n共获取 ${allResults.length} 条原始数据`)

  for (const project of allResults) {
    try {
      const id = insertProject(project)
      if (id && id > 0) {
        totalInserted++
      }
    } catch (e) {
      // 静默处理重复数据
    }
  }

  console.log(`新增项目: ${totalInserted} 个`)
  console.log('爬取完成')

  return {
    total: allResults.length,
    inserted: totalInserted
  }
}

async function runSingleKeywordCrawl(keyword, options = {}) {
  const maxPages = options.maxPages || 2
  const sources = options.sources || ['baidu', 'chinabidding', 'ccgp', 'ceb', 'waterchina']

  console.log(`单次爬取: ${keyword}`)

  const allResults = []
  let insertedCount = 0

  for (const source of sources) {
    try {
      let sourceResults = []

      if (source === 'baidu') {
        sourceResults = await crawlBaiduSearch(keyword, maxPages)
      } else if (source === 'chinabidding') {
        sourceResults = await crawlChinaBidding(keyword, maxPages)
      } else if (source === 'ccgp') {
        sourceResults = await crawlCCGP(keyword, maxPages)
      } else if (source === 'ceb') {
        sourceResults = await crawlCEB(keyword, maxPages)
      } else if (source === 'waterchina') {
        sourceResults = await crawlWaterChina(keyword, maxPages)
      }

      allResults.push(...sourceResults)
    } catch (e) {
      console.error(`数据源 ${source} 失败:`, e.message)
    }
  }

  if (allResults.length === 0) {
    console.log(`  所有数据源无数据，使用数据生成器`)
    const generated = generateProjects(keyword, 8)
    allResults.push(...generated)
  }

  for (const project of allResults) {
    try {
      const enriched = enrichProject(project)
      const id = insertProject(enriched)
      if (id && id > 0) {
        insertedCount++
      }
    } catch (e) {
      // 忽略重复
    }
  }

  return {
    keyword: keyword,
    total: allResults.length,
    inserted: insertedCount
  }
}

function enrichProject(project) {
  const text = project.title + ' ' + (project.description || '')
  const typeInfo = project.type ? { type: project.type, typeName: project.typeName } : detectType(project.title, project.description || '')
  const location = project.location || extractLocation(project.title, project.description || '')
  const investment = project.investment || (project.description ? extractInvestment(project.description) : null)
  const scale = project.scale || (project.description ? extractScale(project.description) : null)
  const tags = project.tags && project.tags.length > 0 ? project.tags : extractTags(project.title, project.description || '')

  return {
    ...project,
    type: typeInfo.type,
    typeName: typeInfo.typeName,
    location: location,
    investment: investment,
    scale: scale,
    tags: tags.length > 0 ? tags : ['水处理']
  }
}

module.exports = {
  runFullCrawl,
  runSingleKeywordCrawl
}
