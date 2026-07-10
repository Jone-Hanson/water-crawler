const { fetchHTML, cheerio, extractTags, detectType, extractLocation, extractInvestment, extractScale, sleep } = require('../crawlerBase')

const BASE_URL = 'https://www.chinabidding.com.cn'

async function crawlChinaBidding(keyword, maxPages = 3) {
  const results = []
  console.log(`开始爬取中国招标网 - 关键词: ${keyword}`)

  for (let page = 1; page <= maxPages; page++) {
    try {
      const url = `https://www.chinabidding.com.cn/search?q=${encodeURIComponent(keyword)}&page=${page}`
      console.log(`  请求: ${url}`)

      const html = await fetchHTML(url)

      if (!html) {
        console.log(`  第 ${page} 页抓取失败`)
        continue
      }

      const $ = cheerio.load(html)
      const items = $('.list-item, .search-list li, .zb-list li, .news-list li')

      if (items.length === 0) {
        const altItems = $('ul li a, table tr a')
        console.log(`  第 ${page} 页使用备选选择器: ${altItems.length} 个链接`)
        
        for (let i = 0; i < Math.min(altItems.length, 20); i++) {
          try {
            const titleEl = $(altItems[i])
            const title = titleEl.text().trim()
            const link = titleEl.attr('href')

            if (!title || !link || title.length < 5) continue

            const fullUrl = link.startsWith('http') ? link : BASE_URL + (link.startsWith('/') ? '' : '/') + link
            
            const project = {
              title: title,
              sourceUrl: fullUrl,
              source: '中国招标网',
              publishDate: null
            }

            results.push(project)
          } catch (e) {
            // 单个item失败继续处理下一个
          }
        }
      } else {
        for (let i = 0; i < Math.min(items.length, 20); i++) {
          try {
            const item = $(items[i])
            const titleEl = item.find('a').first()
            const title = titleEl.text().trim()
            const link = titleEl.attr('href')
            const dateText = item.find('.date, .time, span').last().text().trim()

            if (!title || !link) continue

            const fullUrl = link.startsWith('http') ? link : BASE_URL + (link.startsWith('/') ? '' : '/') + link
            const publishDate = parseDate(dateText)

            const project = {
              title: title,
              sourceUrl: fullUrl,
              source: '中国招标网',
              publishDate: publishDate
            }

            results.push(project)
          } catch (e) {
            // 单个item失败继续处理下一个
          }
        }
      }

      console.log(`  第 ${page} 页完成: 当前累计 ${results.length} 条`)
      await sleep(2000 + Math.random() * 1000)
    } catch (e) {
      console.error(`  第 ${page} 页出错:`, e.message)
      break
    }
  }

  console.log(`中国招标网 - 共获取 ${results.length} 条`)
  return results
}

async function crawlDetail(url) {
  try {
    const html = await fetchHTML(url)
    if (!html) return null

    const $ = cheerio.load(html)
    const content = $('.detail-content, .content, .article-content, .zb-content').text().trim()

    return {
      content: content,
      html: html
    }
  } catch (e) {
    console.error('详情页抓取失败:', e.message)
    return null
  }
}

function parseDate(text) {
  if (!text) return null

  const patterns = [
    /(\d{4}-\d{2}-\d{2})/,
    /(\d{4}\/\d{2}\/\d{2})/,
    /发布时间[：:]\s*(\d{4}-\d{2}-\d{2})/
  ]

  for (const pattern of patterns) {
    const match = text.match(pattern)
    if (match) {
      return match[1].replace(/\//g, '-')
    }
  }

  return null
}

module.exports = {
  crawlChinaBidding,
  crawlDetail
}
