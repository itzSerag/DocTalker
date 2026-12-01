import axios from 'axios';
import * as cheerio from 'cheerio';
import AppError from './appError';
import { publicUrl, publicHttpAgent, publicHttpsAgent } from './publicUrl';

export const scrapeWebpage = async (url: string): Promise<string> => {
    try {
        let target = publicUrl(url);
        let response;
        for (let redirects = 0; redirects <= 5; redirects++) {
            response = await axios.get(target.href, {
                proxy: false,
                httpAgent: publicHttpAgent,
                httpsAgent: publicHttpsAgent,
                maxRedirects: 0,
                maxContentLength: 5 * 1024 * 1024,
                responseType: 'text',
                validateStatus: (status) => status >= 200 && status < 400,
                headers: {
                    'User-Agent':
                        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                },
                timeout: 15000,
            });
            if (response.status < 300) break;
            if (!response.headers.location || redirects === 5)
                throw new AppError('The webpage has too many redirects.', 400);
            target = publicUrl(new URL(response.headers.location, target).href);
        }
        if (!response) throw new AppError('Could not fetch this webpage.', 400);

        const $ = cheerio.load(response.data);

        // Remove scripts, styles, and navigational junk
        $('script, style, noscript, svg, nav, footer, header, iframe').remove();

        let text = $('body').text().trim();

        // Normalize whitespaces
        text = text.replace(/\s+/g, ' ').trim();

        if (!text) {
            throw new AppError('Could not extract readable text from webpage', 400);
        }

        return text;
    } catch (error: any) {
        if (error instanceof AppError) throw error;
        console.error('Error fetching webpage:', error.message);
        throw new AppError(`Failed to fetch webpage: ${error.message}`, 400);
    }
};

export default { scrapeWebpage };
