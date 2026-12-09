# BiSECt Lab website

Source of <https://bisect-group.github.io>. Jekyll site with a custom theme.

## Edit content

| What | Where |
| --- | --- |
| Home, Research, Lab Members, Publications, Software, Contact pages | `_pages/` (front matter sets `layout`, `permalink`, `nav`, `nav_order`) |
| Home page tagline and the "Our Research" text | `_pages/index.md` |
| Research areas and projects | `_data/research.yml` |
| Members and their groups | `_data/people.yml`, `_data/people_groups.yml` (photos in `assets/img/people/`) |
| News items (the News page is off for now) | `_news/YYYY-MM-slug.md` |
| Papers | `_bibliography/papers.bib` |

Research fields:

- `areas`: the research areas. Each has a `key`, a `title`, a `summary`, and `scenes`: the scenes of the home page animation that belong to it. A scene has a `key`, a one-word `label` (the tab under the animation), and optionally a `line` (shown while it plays; the area's title when left out). An area with two scenes shows both animations on the Research page.
- `detail` holds further paragraphs. `parts` lists the sub-problems, each with a `title` and `text`; `parts_intro` is a line shown above them, and it also numbers them. `topics` lists larger pieces of an area, each with a `title`, `text` (paragraphs), and its own `parts`.
- `archived`: areas taken off the site and kept for later. Nothing shows them.
- The wording of the areas, of the Research page introduction, and of "Our Research" on the home page comes from Nirav's research statement. Keep it word for word. Two exceptions are marked in the file: the title of the process control area and the summary of the public health area.
- `cards`: a list of projects with `title`, `tag`, `summary`, and `links` (each link has `label` and `url`). `area` attaches a project to a research area by its `key`. A project with no `area` appears under "More from the lab". `archived: true` hides a project.
- The Software page lists every project that has a link whose label contains "code".

People fields:

- `name`, `role` (separate several roles with `;`)
- `lead: true` for the head of the lab
- The Lab Members page shows each member as a card with photo, name and role. Clicking a card opens the full profile in a window on the same page; each profile also has its own address, such as `/people/#prerna-bhalla`. Within a group, members are listed alphabetically by name. The head of the lab is shown in full at the top.
- `category`: the group the member is listed under. The groups and their order are in `_data/people_groups.yml` (postdoc, phd, associate, ms, mtech, dual, alumni). Research scientists are listed with the postdoctoral researchers, and research fellows with the project associates..
- `program`, `joined` (year), `guides`: shown in small text under the role
- `degree`, `now`: for alumni, the degree completed and the current position
- `photo`: path such as `assets/img/people/name.webp`, or `null` to show an initial. Use a square photo with no location data in it.
- `bio`: Markdown text
- `topics`: a list of research topics. The profile shows the first five.
- `links`: `email`, `scholar`, `orcid`, `github`, `linkedin`, or `website`
- `todo`: an internal note. The site never shows it.

News is off the site for now. To bring it back, set `published` and `nav` to `true` in `_pages/news.md`. News fields:

- `date`: the full date, for example `2026-09-15`. The site shows the month and year.
- `title`: the bold heading
- The body is Markdown.

Optional bib fields: `abbr`, `html` (project page), `pdf`, `doi`, `code`, `arxiv`, `note`, `selected={true}` (show on Home).

## Design switches and versions

The look of the site is set by switches: hero layout, how the dots behave next to the lab name and how strongly, dot field outline, opening scene, research layout, and portrait shape. `_data/designs.yml` lists every switch and its options, the named versions (each a combination of switch values), and which version is the default.

- The default version's switches are written onto `<html>` as `data-` attributes when the site is built. `assets/css/site.css` and `assets/js/dotfield.js` read them.
- To change the site's design, change `default` in `_data/designs.yml`, or edit that version's `set`.
- Type (Inter) and colours (Ink and blue) are fixed since 9 Dec 2026. They are plain tokens in `:root` in `assets/css/site.css`.
- To add a switch option, add it to `knobs` in `_data/designs.yml` and write its CSS under the matching section of `assets/css/site.css`.

The design tool, the Versions page, and the frozen copies exist only on the test copy of the site, where `TESTING.md` covers them.

## The dot animation

`assets/js/dotfield.js` draws the field of dots on the home page. It has five scenes: `molecules`, `reactions`, `networks`, `processes`, and `populations`. Each research area in `_data/research.yml` names the scenes that belong to it. An optional opening scene, `title`, writes the lab name in dots.

- `<canvas data-dotfield="hero">` loops through all scenes. The buttons under it jump to a scene.
- `<canvas data-dotfield="glyph" data-scene="networks">` plays one scene once and holds its last frame.
- Add `?df_scene=networks&df_t=3.5` to the home page URL to freeze the animation on one frame. `df_scene` takes a scene key, or 0 to 4 for the five research scenes.
- Text laid over the hero changes the dots next to its letters: they fade, change colour, shrink, or leave an empty box (the `behind` switch), by an amount set with the `strength` switch. The effect follows the letter shapes. Mark the element with `data-dotfield-mask`. Use `data-dotfield-mask="soft"` for small text, under which dots always fade, and `data-dotfield-gain` to make thin lettering count as heavier. `?df_mask=1` shows the letter shapes the dots react to.
- The animation stops for visitors who ask their system for reduced motion. They see each scene's finished frame.

## Build locally

```bash
bundle install
bundle exec jekyll serve
```

Use Ruby 4.0. The site opens at <http://localhost:4000>.

## Deploy

A push to `main` runs `.github/workflows/deploy.yml`. It builds the site with Ruby 4.0 and publishes `_site` to the `gh-pages` branch. GitHub Pages serves `gh-pages`.

`gh-pages` is generated. Never edit it by hand. Each deploy replaces its whole content, so it cannot hold preview folders.

The Actions tab shows each run. After a green run, Pages can take a few minutes to update.

## Logos and icons

Logos are in `assets/img/logos/`.

The tab icon files are `favicon.ico`, `favicon-32.png`, `favicon-192.png`, and `apple-touch-icon.png`. `_includes/head.html` links the first, second, and fourth.

## Theme

- Layouts are in `_layouts/`, partials in `_includes/`, and styles in `assets/css/site.css`.
- The font (Inter) is in `assets/fonts/` with its licence. The site loads no external resources.
- Dark mode follows the system setting on a first visit. The round button in the header switches it and saves the choice in `localStorage` (`theme`). A small script in `_includes/head.html` applies the saved choice before the page paints. The dark colours are the second token block in `assets/css/site.css` (written twice: once for `data-theme="dark"`, once for the system setting). `assets/js/dotfield.js` has a matching dark set of dot colours and redraws when the theme changes.
- The first version (v0) follows the layout of the Newman Lab site at Stanford (<https://anlab.stanford.edu>). Later versions move away from it. The code and the animation are written for this site.

## Licence

The MIT licence in `LICENSE` covers this repository.
