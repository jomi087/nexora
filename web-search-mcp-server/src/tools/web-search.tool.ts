interface BraveSearchResult {
  url: string
  title: string
  snippets: string[]
}

interface BraveSearchResponse {
  grounding?: {
    generic?: BraveSearchResult[]
  }
}

interface WebSearchOptions {
  query: string
  count?: number
  country?: string
  search_lang?: string
  freshness?: string
}

class WebSearchService {
  private readonly apiUrl:URL

  constructor() {
    const braveApiUrl = process.env.BRAVE_API_URL

    if (!braveApiUrl) {
      throw new Error("BRAVE_API_URL is not configured")
    }

    this.apiUrl = new URL(braveApiUrl)
  }

  public async search(options: WebSearchOptions) {
    const apiKey = process.env.BRAVE_API_KEY

    if (!apiKey) {
      throw new Error("BRAVE_API_KEY is not configured")
    }

    if (!options.query.trim()) {
      throw new Error("Search query cannot be empty")
    }

    const response = await fetch(this.apiUrl, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "x-subscription-token": apiKey,
      },
      body: JSON.stringify({
        q: options.query,
        count: options.count ?? 10,
        country: options.country ?? "IN",
        search_lang: options.search_lang ?? "en",
        freshness: options.freshness,
      }),
    })

    if (!response.ok) {
      const errorDetails = await response.text()

      throw new Error(
        `Brave Search API error (${response.status}): ${errorDetails}`,
      )
    }

    const data = (await response.json()) as BraveSearchResponse

    return {
      query: options.query,
      results: data.grounding?.generic ?? [],
    }
  }
}

export const webSearchService = new WebSearchService()
