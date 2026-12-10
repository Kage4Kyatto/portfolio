## One site, two discovery tools

An XML sitemap and an RSS feed can both describe new pages, but they serve different audiences. A sitemap gives search crawlers a structured list of canonical URLs to discover and revisit. It does not force a page into search results or guarantee a ranking.

RSS is for people and feed readers. A subscriber can follow new posts without repeatedly checking the site or relying on a social platform to show an update.

## Keep each output focused

A sitemap should list public, canonical pages that are meant to be discovered. Leave drafts and private routes out, use the correct site origin and base path, and update a page's last-modified date when its content actually changes.

An RSS item should have a stable link, a useful title and summary, and a meaningful publication date. A feed can include the full article too, which lets readers choose whether to visit the site for every post.

Neither file replaces ordinary navigation. Links from the blog index and between related articles help visitors move around the site and give crawlers additional paths to pages.

## Generate both from the same publishing data

For a static blog, manually maintaining article pages, a feed, and a sitemap invites drift. A small build step can use the same published-post list to generate each output. Validate that every published slug has a page, that each canonical URL uses the production base path, and that drafts appear in neither discovery file.

This portfolio's build script generates article pages, the [RSS feed](/blog/feed.xml), and the [XML sitemap](/sitemap.xml) from shared post metadata. The [blog index](/blog/) remains the starting point for readers, while the two discovery files serve their separate purposes.

## Make updates predictable

After publishing, rebuild the static output and check the changed article, feed, and sitemap together. A test that compares sitemap routes with published posts can catch a missing page; a feed check can catch stale links or dates. That small verification step keeps discovery data aligned with what the site actually serves.
