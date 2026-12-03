import Cookies from 'js-cookie';

const cookies = {
/**
 * @description 存储 cookie 值
 * @param {String} name cookie name
 * @param {String} value cookie value
 * @param {Object} setting cookie setting
 */
set: (name = 'default', value = '', cookieSetting = {}) => {
    const currentCookieSetting = {
      expires: 1,
    };
    Object.assign(currentCookieSetting, cookieSetting);
    Cookies.set(`j2admin-${name}`, value, currentCookieSetting);
  },
  
  /**
   * @description 拿到 cookie 值
   * @param {String} name cookie name
   */
  get: (name = 'default') => Cookies.get(`j2admin-${name}`),
  
  /**
   * @description 拿到 cookie 全部的值
   */
  getAll: () => Cookies.get(),
  
  /**
   * @description 删除 cookie
   * @param {String} name cookie name
   */
  remove: (name = 'default') => Cookies.remove(`j2admin-${name}`),
  
  /**
   * @description 删除所有 cookie
   */
  // removeAll: () => Cookies.removeAll()
};

;

export default cookies;
