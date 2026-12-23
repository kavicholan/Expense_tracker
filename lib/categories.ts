import { CATEGORIES, type Category } from './types';

/** Words that decide the category. Add your own here. */
const KEYWORDS: Record<Exclude<Category, 'Lend' | 'Other'>, string> = {
  Food: `food, tea, chai, coffee, lunch, dinner, breakfast, brunch, snack, tiffin, meal, juice, restaurant,
    hotel food, cafe, canteen, mess, swiggy, zomato, eatsure, dominos, pizza, burger, sandwich, biryani, dosa,
    idli, vada, puri, poori, parotta, paratha, chapati, roti, naan, curry, thali, noodles, fried rice, momos,
    samosa, puff, roll, shawarma, chaat, pani puri, ice cream, icecream, candy, dessert, cake, sweets, chocolate,
    bakery, mcdonalds, kfc, subway, starbucks, soft drink, cool drink, coconut water, milkshake, lassi, beer`,
  Groceries: `groceries, grocery, vegetable, veggies, veg shop, fruit, milk, curd, paneer, butter, ghee, cheese,
    egg, bread, rice, atta, flour, dal, oil, cooking oil, sugar, salt, masala, spices, onion, tomato, potato,
    banana, apple, mango, coconut, chicken, mutton, fish, meat, coffee powder, tea powder, water can,
    supermarket, kirana, provisions, bigbasket, blinkit, zepto, instamart, swiggy instamart, dmart, jiomart,
    detergent, soap, dishwash, toothpaste`,
  Travel: `travel, auto, autorickshaw, rickshaw, cab, taxi, uber, ola, rapido, namma yatri, bus, train, metro,
    flight, petrol, diesel, fuel, cng, ev charging, toll, fastag, parking, bike taxi, irctc, redbus, bus ticket,
    train ticket, flight ticket, metro card, metro recharge, fastag recharge, hotel, hotel room, oyo, airbnb, visa fee`,
  Bills: `bill, electricity, current bill, eb, eb bill, power bill, water bill, gas, gas cylinder, cylinder, lpg,
    rent, house rent, maintenance, wifi, broadband, internet, recharge, mobile recharge, phone recharge,
    phone bill, mobile bill, postpaid, prepaid, airtel, jio, vi recharge, bsnl, dth, insurance, premium, emi,
    loan, property tax, tax, school fees, college fees, tuition, maid, maid salary, cook salary`,
  Shopping: `shopping, amazon, flipkart, myntra, ajio, meesho, nykaa, clothes, clothing, shirt, tshirt, t-shirt,
    pant, jeans, trouser, dress, saree, kurta, kurti, jacket, shoe, sandal, slipper, chappal, sock, bag, watch,
    wallet, belt, jewellery, gold, mobile, phone, mobile cover, phone cover, phone case, charger, cable,
    earphones, headphones, laptop, electronics, furniture, gift, toy, utensils, bedsheet, cosmetics, perfume,
    book, stationery, ikea, decathlon, croma`,
  Health: `health, medicine, medical, tablet, pharmacy, chemist, doctor, hospital, clinic, dentist, dental,
    checkup, blood test, lab test, scan, xray, x-ray, physio, vaccine, gym, yoga, protein powder, spectacles,
    eye test, health insurance, apollo pharmacy, apollo, netmeds, pharmeasy, 1mg, vitamins`,
  Entertainment: `entertainment, movie, movie ticket, cinema, pvr, inox, bookmyshow, netflix, prime video,
    amazon prime, hotstar, jiohotstar, spotify, youtube premium, concert, show, game, gaming, playstation, steam,
    bowling, turf, cricket, party, pub, amusement park, museum, zoo`,
};

/** Money lent is a loan whatever it was for, so this comes before the words above. */
const LENDING = /\b(?:lend(?:s|ed|ing)?|lent)\b/;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const MATCHERS = Object.entries(KEYWORDS).flatMap(([category, list]) =>
  list.split(',').map((item) => {
    const keyword = item.replace(/\s+/g, ' ').trim();
    return {
      category: category as Category,
      length: keyword.length,
      words: keyword.split(' ').length,
      pattern: new RegExp(`(?<![a-z0-9])${escape(keyword)}(?:s|es)?(?![a-z0-9])`, 'g'),
    };
  }));

/**
 * Picks a category from the words in a description. A phrase beats a single word
 * ("phone bill" over "phone"). Between single words the last one wins, because in
 * English it is usually the thing itself ("milk tea" is a tea).
 */
export function categorize(description: string): Category {
  const text = description.toLowerCase();
  if (LENDING.test(text)) return 'Lend';
  let best: { category: Category; words: number; end: number; length: number } | null = null;
  for (const { category, words, length, pattern } of MATCHERS) {
    for (const match of text.matchAll(pattern)) {
      const end = match.index + match[0].length;
      if (!best || words > best.words
        || (words === best.words && (end > best.end || (end === best.end && length > best.length)))) {
        best = { category, words, end, length };
      }
    }
  }
  return best?.category ?? 'Other';
}

export function readCategory(text: string): Category | null {
  const name = text.trim().toLowerCase();
  return CATEGORIES.find((c) => c.toLowerCase() === name) ?? null;
}
