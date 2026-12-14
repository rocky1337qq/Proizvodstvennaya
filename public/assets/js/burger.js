document.querySelector('.burger').addEventListener('click', function() {
    this.classList.toggle('active');
    document.querySelector('.shapka').classList.toggle('active');
});

document.querySelectorAll('.shapkalist').forEach(link => {
    link.addEventListener('click', function() {
        document.querySelector('.burger').classList.remove('active');
        document.querySelector('.shapka').classList.remove('active');
    });
});
