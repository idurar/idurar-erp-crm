import currency from 'currency.js';

const calculate = {
  add: (firstValue: any, secondValue: any) => {
    return currency(firstValue).add(secondValue).value;
  },
  sub: (firstValue: any, secondValue: any) => {
    return currency(firstValue).subtract(secondValue).value;
  },
  multiply: (firstValue: any, secondValue: any) => {
    return currency(firstValue).multiply(secondValue).value;
  },
  divide: (firstValue: any, secondValue: any) => {
    return currency(firstValue).divide(secondValue).value;
  },
};

export default calculate;
