/*
  This is a file of data and helper functions that we can expose and use in our templating function
*/

// FS is a built in module to node that let's us read files from the system we're running on
const fs = require('fs');

const currency = require('currency.js');

// moment.js is a handy library for displaying dates. We need this in our templates to display things like "Posted 5 minutes ago"
// Ambient declaration only: preserves the original bare `moment(...)` references.
declare const moment: (input: string | Date) => any;

// inserting an SVG
const icon = (name: string) => {
  try {
    return fs.readFileSync(`./public/images/icons/${name}.svg`);
  } catch {
    return null;
  }
};

const image = (name: string) => fs.readFileSync(`./public/images/photos/${name}.jpg`);

// Some details about the site
const siteName = `Express.js / MongoBD / Rest Api`;

const timeRange = (start: string | Date, end: string | Date, format?: string, interval?: number): string[] => {
  if (format == undefined) {
    format = 'HH:mm';
  }

  if (interval == undefined) {
    interval = 60;
  }
  interval = interval > 0 ? interval : 60;

  const range = [];
  while (moment(start).isBefore(moment(end))) {
    range.push(moment(start).format(format));
    start = moment(start).add(interval, 'minutes');
  }
  return range;
};

const calculate = {
  add: (firstValue: number, secondValue: number): number => {
    return currency(firstValue).add(secondValue).value;
  },
  sub: (firstValue: number, secondValue: number): number => {
    return currency(firstValue).subtract(secondValue).value;
  },
  multiply: (firstValue: number, secondValue: number): number => {
    return currency(firstValue).multiply(secondValue).value;
  },
  divide: (firstValue: number, secondValue: number): number => {
    return currency(firstValue).divide(secondValue).value;
  },
};

module.exports = {
  moment: require('moment'),
  icon,
  image,
  siteName,
  timeRange,
  calculate,
};

export {};
