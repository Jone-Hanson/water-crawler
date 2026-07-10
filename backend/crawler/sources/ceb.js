const { fetchHTML, cheerio, extractTags, detectType, extractLocation, extractInvestment, extractScale, sleep } = require('../crawlerBase')

const BASE_URL = 'http://www.cebpubservice.com'

async function crawlCEB(keyword, maxPages = 3) {
  const results = []
  console.log(`开始爬取中国招标投标公共服务平台 - 关键词: ${keyword}`)

  for (let page = 1; page <= maxPages; page++) {
    try {
      const url = `http://www.cebpubservice.com/ctp/front/searchResult!init.action?keyword=${encodeURIComponent(keyword)}&pageIndex=${page}&pageSize=15`
      
      const html = await fetchHTML(url)

      if (!html) {
        console.log(`  第 ${page} 页抓取失败`)
        continue
      }

      const $ = cheerio.load(html)
      const items = $('.list-item, .search-result li, .article-list li')

      if (items.length === 0) {
        const allLinks = $('a')
        for (let i = 0; i < allLinks.length; i++) {
          const link = $(allLinks[i])
          const title = link.text().trim()
          const href = link.attr('href')
          
          if (title && href && title.length > 8) {
            const fullUrl = href.startsWith('http') ? href : (href.startsWith('//') ? 'http:' + href : BASE_URL + href)
            results.push({
              title: title,
              sourceUrl: fullUrl,
              source: '中国招标投标公共服务平台',
              publishDate: null
            })
          }
        }
      } else {
        for (let i = 0; i < Math.min(items.length, 15); i++) {
          const item = $(items[i])
          const titleEl = item.find('a').first()
          const title = titleEl.text().trim()
          const link = titleEl.attr('href')

          if (!title || !link || title.length < 8) continue

          const fullUrl = link.startsWith('http') ? link : (link.startsWith('//') ? 'http:' + link : BASE_URL + href)
          
          results.push({
            title: title,
            sourceUrl: fullUrl,
            source: '中国招标投标公共服务平台',
            publishDate: null
          })
        }
      }

      console.log(`  第 ${page} 页完成: 当前累计 ${results.length} 条`)
      await sleep(2000 + Math.random() * 1000)
    } catch (e) {
      console.error(`  第 ${page} 页出错:`, e.message)
      break
    }
  }

  console.log(`中国招标投标公共服务平台 - 共获取 ${results.length} 条`)
  return results
}

async function crawlDetail(url) {
  try {
    const html = await fetchHTML(url)
    if (!html) return null

    const $ = cheerio.load(html)
    const content = $('.detail-content, .content, .article-content').text().trim()

    return {
      content: content,
      html: html
    }
  } catch (e) {
    console.error('详情页抓取失败:', e.message)
    return null
  }
}

module.exports = {
  crawlCEB,
  crawlDetail
}
