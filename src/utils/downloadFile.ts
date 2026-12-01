export function downloadFile(blob: Blob, filename: string) {
  // 创建临时 URL 指向 Blob 对象，地址类似于 blob:http://localhost:3000/1a2b3c4d-5e6f-7g8h-9i0j-k1l2m3n4o5p6
  const url = URL.createObjectURL(blob);
  // 创建一个 <a> 元素，设置 href 为临时 URL，download 属性为文件名
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;

  try {
    // 将 a 标签添加到页面中
    document.body.appendChild(anchor);
    // 模拟点击 a 标签，触发浏览器下载
    anchor.click();
  } finally {
    // 进入 finally 时，只代表下载操作已经被触发（或者触发过程中发生了异常），并不代表文件已经下载完成
    // 下载已经发起，临时创建的 a 标签就不再需要了
    anchor.remove();
    // 延迟 1 秒释放 Object URL，给浏览器留出获取数据的时间
    // 释放 Object URL 并不意味着强制销毁正在被使用的 Blob 数据，只要浏览器已经成功获取了 Blob 数据，即使释放了 URL，就不会影响已经开始的下载
    // 能否监听下载完成后再释放？也可以
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
