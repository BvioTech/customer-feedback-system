import cookies from './util.cookies';
import log from './util.log';

const util = {
  cookies,
  log,
  /**
 * @description 更新标题
 * @param {String} title 标题
 */
title: (title: string) => {
    const processTitle = process.env.VUE_APP_TITLE || 'ADMIN';
    window.document.title = `${processTitle}${title ? ` | ${title}` : ''}`;
  },
  
  /**
   * @description 打开新页面
   * @param {String} url 地址
   */
  open: (url: string) => {
    const a = document.createElement('a');
    a.setAttribute('href', url);
    a.setAttribute('target', '_blank');
    a.setAttribute('id', 'link-temp');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(document.getElementById('link-temp')!);
  },
  
  /**
   * 获取第一个表格的可视化高度
   * @param {*} extraHeight 额外的高度(表格底部的内容高度 Number类型,默认为74)
   * @param {*} id 当前页面中有多个table时需要制定table的id
   */
  getTableScroll: ({ extraHeight, id }: any = {}) => {
    if (typeof extraHeight === 'undefined') {
      //  默认底部分页64 + 边距10
      extraHeight = 84;
    }
    let tHeader = null;
    if (id) {
      tHeader = document.getElementById(id)
        ? document.getElementById(id)!.getElementsByClassName('ant-table-thead')[0] : null;
    } else {
      tHeader = document.getElementsByClassName('ant-table-thead')[0];
    }
    // 表格内容距离顶部的距离
    let tHeaderBottom = 0;
    if (tHeader) {
      tHeaderBottom = tHeader.getBoundingClientRect().bottom;
    }
    // 窗体高度-表格内容顶部的高度-表格内容底部的高度
    // let height = document.body.clientHeight - tHeaderBottom - extraHeight
    const height = `calc(100vh - ${tHeaderBottom + extraHeight}px)`;
    return height;
  },
};



export default util;
