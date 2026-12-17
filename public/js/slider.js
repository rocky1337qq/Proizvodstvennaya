document.addEventListener("DOMContentLoaded", () => {
  const images = [
    "/images/17promaxORANGE.jpg",
    "/images/iphoneORANGE-2.jpg",
    "/images/iphoneORANGE-3.jpg"
  ];

  let index = 0;
  const img = document.getElementById("mainImage");
  const left = document.querySelector(".arrow.left");
  const right = document.querySelector(".arrow.right");

  right.onclick = () => {
    index = (index + 1) % images.length;
    img.src = images[index];
  };

  left.onclick = () => {
    index = (index - 1 + images.length) % images.length;
    img.src = images[index];
  };
});
