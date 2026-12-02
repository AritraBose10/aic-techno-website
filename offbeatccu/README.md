# Offbeat CCU — static site

A static copy of **offbeatccu.com**, taken from the live WordPress site on 2 December 2026.
It looks and behaves the same, but it has no WordPress, PHP, database or admin login,
so there is nothing for attackers to break into.

## What's in it

| Page | Path |
|---|---|
| Home | `/` |
| About Us (the menu links here) | `/about-us-dark/` |
| About Us (older page) | `/about-us/` |
| Our Brands | `/our-brands/` |
| Events | `/all-events/` |
| Blog | `/blog/` |
| Bengal City Nirman | `/bcn/` |
| Cafe Offbeat Up There | `/brands/cafe-offbeat-up-there/` |
| Offbeat Bunkers | `/offbeatbunkers/` |
| Suites by Offbeat | `/suits-by-offbeat/` |
| Contact / Get in touch | `/contact/`, `/get-in-touch/` |

Images, fonts, CSS and JavaScript stay at their original WordPress paths (`/wp-content/...`, `/wp-includes/...`),
so links from Google and social media still work.

## What changed from the WordPress site

- **Removed:** the WordPress login, REST API, XML-RPC, RSS feeds, oEmbed and emoji scripts, and the version tags.
- **Contact forms:** Contact Form 7 needed PHP, so a small script (`assets/js/contact-form.js`) replaces it.
  When a visitor submits the form, their email app opens with a message to `digital@offbeatccu.com`, already filled in.
  To receive messages directly instead, set `FORM_ENDPOINT` in that file to a form service URL
  (for example Formspree, Web3Forms or a Google Apps Script web app).
- **Fonts:** the Google font files (Roboto, Roboto Slab, Syne, Marcellus, Arone Sans) pointed to an old Hostinger staging server, so on the live site they
  never loaded. They are now included with the site.
- **Instagram block:** the home page printed a broken `[insta-gallery id="0"]` shortcode as plain text. It has been removed;
  the "Follow us" button next to it still works.
- **Added:** `404.html`, `robots.txt`, `sitemap.xml`, security headers and redirects for old URLs (`vercel.json`).

Google Analytics (`GT-P85WDNG4`), the Google Map and the "Book Now" link to the booking engine are unchanged.

## Deploying on Vercel

1. In Vercel, click **Add New → Project** and import this repository.
2. Set **Root Directory** to `offbeatccu`. Set the framework preset to **Other**, with no build command and no output directory.
3. Deploy, then under **Settings → Domains** add `offbeatccu.com` and `www.offbeatccu.com`, and update the DNS records as Vercel shows.
4. Once the domain points to Vercel, turn off the old WordPress hosting.

The site also works on any other static host (Netlify, Cloudflare Pages, GitHub Pages, or plain Apache/Nginx),
because each page is a `folder/index.html` file.

## Editing content

Each page is plain HTML exported from Elementor. To change text, open the page's `index.html` and edit the words in place.
To change an image, replace its file in `wp-content/uploads/...` using the same name.
Bigger layout changes are easiest to make by copying an existing section and editing it.

## Preview locally

```bash
cd offbeatccu
python3 -m http.server 8000
# open http://localhost:8000
```
