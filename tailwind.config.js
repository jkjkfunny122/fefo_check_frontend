/** @type {import('tailwindcss').Config} */
module.exports = {
    content: ['./public/**/*.html', './public/asset/js/**/*.js'],
    theme: {
        extend: {
            fontFamily: {
                kanit: ['Kanit', 'DM Sans', 'Noto Sans Thai', 'sans-serif'],
                sans: ['Kanit', 'DM Sans', 'Noto Sans Thai', 'sans-serif'],
            },
            fontSize: {
                xs: ['12px', { lineHeight: '16px' }],
                sm: ['13px', { lineHeight: '20px' }],
                base: ['15px', { lineHeight: '24px' }],
                lg: ['17px', { lineHeight: '26px' }],
                xl: ['20px', { lineHeight: '28px' }],
                '2xl': ['24px', { lineHeight: '32px' }],
                '3xl': ['30px', { lineHeight: '36px' }],
                '4xl': ['36px', { lineHeight: '44px' }],
            },
        },
    },
    plugins: [],
};

