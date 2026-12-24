# Saadnama

Out of office: the non-work half of [saadh.info](https://saadh.info): a small hardcover book,
still being written. Scroll to turn the pages on a laptop, swipe on a phone.

- Live site: https://saadh.info/ooo/

Plain HTML with no build step. Pushing to `main` publishes it with GitHub Pages.

## Write a chapter

All the text is in `index.html`. Each chapter looks like this:

```html
<article class="chapter" id="lahore" data-tbd>
  <h2>Lahore, now and then</h2>
  <figure>
    <div class="empty">Photo archive in progress</div>
    <figcaption>b. 1996</figcaption>
  </figure>
  <div class="text">
    <p>TBD. I am still working on this part of the written archive.</p>
  </div>
</article>
```

1. Write the text. One photo and about 40 words fit a phone page.
2. Put the photo in `photos/` and swap the `empty` line for
   `<img src="photos/lahore.jpg" alt="What the photo shows">`.
   The frame is upright (about 4 by 5) and crops the edges.
3. Delete `data-tbd`. The contents page then shows a page number instead of "tbd".

If you rename a chapter, change it in the contents list at the top too. The `id`
is its link, for example https://saadh.info/ooo/#lahore.

Before adding a photo, make it about 1600 pixels tall and remove its location
data. This repository is public, and old versions stay in its history.

If you change `book.css` or `book.js`, raise the `?v=2` number after each name
in `index.html`, so that browsers fetch the new version.

## Run locally

```
python3 -m http.server 8000
```

Then visit http://localhost:8000.

## License

Code is under the MIT License. Words and photos are copyright Saad Hassan, all
rights reserved. See [LICENSE](LICENSE).
