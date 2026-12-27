// What the owner asked to keep out of the AI channels: the MCP, llms.txt, the
// sitemap, the structured data and the site chat. A line that mentions one of
// these never reaches them, wherever it came from (code, tables or pages).
// To keep another project private, add its name here.
const PRIVATE = /חיפה|haifa|מטה[\s־-]*אשר|mat+e[hy]?[\s-]*asher|פסטיבל|festival|eprmuni|matnasmatteasher/i

export const isPrivateTopic = (text: string) => PRIVATE.test(text)

/** The same text without the lines that mention a private project. */
export const publicOnly = (text: string) => text.split('\n').filter((l) => !isPrivateTopic(l)).join('\n')
