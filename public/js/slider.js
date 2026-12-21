document.addEventListener("DOMContentLoaded", () => {
  const defaultImages = [
    "/images/17promaxORANGE.jpg",
    "/images/iphoneORANGE-2.jpg",
    "/images/iphoneORANGE-3.jpg"
  ];

  let index = 0;
  const img = document.getElementById("mainImage");
  const left = document.querySelector(".arrow.left");
  const right = document.querySelector(".arrow.right");
  if (!img || !left || !right) return;

  const getImages = () =>
    (window.productImages && window.productImages.length) ? window.productImages : defaultImages;

  const show = (shift) => {
    const images = getImages();
    index = (index + shift + images.length) % images.length;
    img.src = images[index];
  };

  right.onclick = () => show(1);
  left.onclick = () => show(-1);
});
