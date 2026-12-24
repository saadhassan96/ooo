# Saadnama

Out of office: the non-work half of [saadh.info](https://saadh.info): a small hardcover book,
still being written. Scroll to turn the pages on a laptop, swipe on a phone.

- Live site: https://saadh.info/ooo/

Plain HTML with no build step. Pushing to `main` publishes it with GitHub Pages.

## Write a chapter

All the text is in `index.html`. Chapters without a page yet are plain lines in
the contents list, marked "tbd". To write one, for example Lahore:

1. Add its page after the contents section, in the order of the contents:

   ```html
   <article class="chapter" id="lahore">
     <h2>Lahore then, and every now and then</h2>
     <figure>
       <img src="photos/lahore.jpg" alt="What the photo shows">
       <figcaption>b. 1996</figcaption>
     </figure>
     <div class="text">
       <p>The text. About 40 words fit a phone page.</p>
     </div>
   </article>
   ```

   A page without a photo works too. Leave out the `<figure>`.

2. Put the photo in `photos/`. The frame is upright (about 4 by 5) and crops the
   edges.
3. In the contents list, make its line a link by wrapping what is inside `<li>` in
   `<a href="#lahore">...</a>`. The "tbd" then turns into a page number.

The `id` is the chapter's link, for example https://saadh.info/ooo/#lahore.

Before adding a photo, make it about 1600 pixels tall and remove its location
data. This repository is public, and old versions stay in its history.

If you change `book.css` or `book.js`, raise the `?v=11` number after each name
in `index.html`, so that browsers fetch the new version.

The page sounds in `sounds/` were made for this site, so there is nothing to
credit. Readers can turn them off with the speaker button.

## Run locally

```
python3 -m http.server 8000
```

Then visit http://localhost:8000.

## License

Code is under the MIT License. Words and photos are copyright Saad Hassan, all
rights reserved. See [LICENSE](LICENSE).
