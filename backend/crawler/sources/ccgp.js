const { fetchHTML, cheerio, extractTags, detectType, extractLocation, extractInvestment, extractScale, sleep } = require('../crawlerBase')

const BASE_URL = 'http://www.ccgp.gov.cn'

async function crawlCCGP(keyword, maxPages = 3) {
  const results = []
  console.log(`开始爬取中国政府采购网 - 关键词: ${keyword}`)

  try {
    const url = `http://search.ccgp.gov.cn/bxsearch?searchtype=2&page_index=1&bidType=0&dbselect=bidx&kw=${encodeURIComponent(keyword)}&start_time=&end_time=&timeType=6&searchScope=all&searchType=1&showPurchaselist=1`
    
    const html = await fetchHTML(url)

    if (!html) {
      console.log(`  第 1 页抓取失败`)
      return results
    }

    const $ = cheerio.load(html)
    const items = $('.vT-srch-result-list li')

    if (items.length === 0) {
      console.log(`  页面无数据，尝试解析所有链接`)
      const allLinks = $('a')
      for (let i = 0; i < allLinks.length; i++) {
        const link = $(allLinks[i])
        const title = link.text().trim()
        const href = link.attr('href')
        
        if (title && href && title.length > 8 && href.includes('ccgp')) {
          const fullUrl = href.startsWith('http') ? href : (href.startsWith('//') ? 'http:' + href : BASE_URL + href)
          results.push({
            title: title,
            sourceUrl: fullUrl,
            source: '中国政府采购网',
            publishDate: null
          })
        }
      }
    } else {
      for (let i = 0; i < Math.min(items.length, 20); i++) {
        const item = $(items[i])
        const titleEl = item.find('a').first()
        const title = titleEl.text().trim()
        const link = titleEl.attr('href')
        const dateText = item.find('span').last().text().trim()

        if (!title || !link) continue

        const fullUrl = link.startsWith('http') ? link : (link.startsWith('//') ? 'http:' + link : BASE_URL + link)
        const publishDate = parseDate(dateText)

        results.push({
          title: title,
          sourceUrl: fullUrl,
          source: '中国政府采购网',
          publishDate: publishDate
        })
      }
    }
  } catch (e) {
    console.error(`  爬取出错:`, e.message)
  }

  console.log(`中国政府采购网 - 共获取 ${results.length} 条`)
  return results
}

async function crawlDetail(url) {
  try {
    const html = await fetchHTML(url)
    if (!html) return null

    const $ = cheerio.load(html)
    const content = $('.vF_detail_content, .content, .article-content, .detail-content').text().trim()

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
  crawlCCGP,
  crawlDetail
}
