# Changelog (Tiếng Việt)

Giống CHANGELOG.md (tiếng Tây Ban Nha, bản gốc), bằng tiếng Việt: ứng dụng hiển thị nó khi đang ở tiếng Việt.

## 1.13.0

- **Chromebook:** Capri thích ứng với cửa sổ và bàn phím của Chromebook.
- **Kick và TikTok trong chế độ live, không cần khóa:** dán liên kết kênh Kick hoặc @tên TikTok của bạn và Capri đọc chat buổi live, giống như với Twitch. Nếu TikTok không phản hồi, cô ấy quay lại đọc bình luận trên màn hình của bạn.
- **Menu được sắp xếp lại và có tìm kiếm:** ở đầu ứng dụng có thanh tìm kiếm tìm được mọi thứ (cài đặt, chức năng, lệnh, trang phục…) và đưa bạn đến thẳng đó, thẻ đã mở sẵn. Các thẻ trong Chức năng và những màn hình dài của Cài đặt giờ được thu gọn, chỉ hiện tên và một dòng để bạn nhìn tổng quan. Lệnh rời khỏi menu dưới (có nút nổi bật trong Có gì mới), trình phát nằm ngay trước Cài đặt và Cài đặt luôn ở cuối. Cửa hàng cộng đồng lên đầu trong Tùy chỉnh và cũng có trong Có gì mới, và phần giới thiệu cái mới giờ có trình quét bảo mật và cửa hàng.
- **Trình quét bảo mật (Chức năng):** kiểm tra ứng dụng và bất kỳ tệp nào bạn chọn mà không xin quyền nguy hiểm (ngân hàng vẫn tin tưởng Capri). Nó đọc dấu hiệu cảnh báo của từng ứng dụng (không đến từ cửa hàng, dịch vụ trợ năng, quản trị viên thiết bị, đọc SMS…) và, nếu bạn dán khóa VirusTotal miễn phí của mình, hỏi xem các trình quét nổi tiếng có đánh dấu ứng dụng hoặc tệp không: chỉ gửi dấu vân tay (SHA-256), không bao giờ gửi tệp. Nó không xóa hay chặn gì; bạn quyết định trong Cài đặt Android. Đây không phải phần mềm diệt virus đầy đủ.
- Sửa lỗi: chọn tệp cho khung chat và tải skin dùng chung một mã nội bộ nên có thể bị nhầm.
- **Hiểu bạn nói chính xác hơn nhiều:** những gì tai thụ động của cô ấy (mô hình nhỏ ngoại tuyến) nghe được sẽ được bộ nhận dạng giọng nói của điện thoại, chính xác hơn nhiều, chuyển lại với ngôn ngữ cố định và lệnh của bạn làm gợi ý; micro tự tăng âm lượng giọng nhỏ. Nếu điện thoại không hỗ trợ, mọi thứ hoạt động như trước.
- **Nghe rõ hơn, với khóa của bạn (tùy chọn):** trong Cài đặt giọng nói, bạn có thể bật để điều bạn nhờ sau khi gọi tên cô ấy được một mô hình Whisper trên đám mây ghi lại, bằng khóa Groq (miễn phí) hoặc OpenAI của bạn. Chỉ âm thanh của yêu cầu đó rời khỏi điện thoại, không bao giờ là việc nghe thụ động, và dùng được trên mọi Android. Nếu lỗi, mọi thứ vẫn như trước.
- **Lệnh nghe sai vẫn được hiểu:** nếu bộ nhận dạng ghi «maja el volumen» hoặc «alo whatsapp», Capri đưa nó về lệnh giống nhất (giờ, ngày, nhạc, âm lượng, đèn pin, thời tiết, mở ứng dụng) khi văn bản gốc không được hiểu, không đụng đến những gì dành cho AI của cô ấy.
- **Tủ đồ được làm mới:** bốn trang phục Giáng sinh mới (Áo len Giáng sinh, Tuần lộc, Ông già Noel và Kẹp hạt dẻ) và bộ lọc theo danh mục (Thường ngày, Anime, Giả tưởng, Game thủ, Cyberpunk, Giáng sinh). Món mới có nhãn «Mới», và thẻ Cá nhân hóa tự đếm và hiển thị trang phục, phụ kiện, nên mọi thứ thêm vào tủ đồ đều xuất hiện ở đó.
- **Phụ kiện Giáng sinh đeo được với mọi trang phục:** sừng tuần lộc có đèn, mũ kẹp hạt dẻ, vương miện tuyết, mũ len có bông, dây đèn Giáng sinh, kẹo gậy và hộp quà.
- **Hiệu ứng chuyển động mới:** tuyết, đèn Giáng sinh, ngôi sao, trái tim, cánh hoa, mưa mã và glitch. Hào quang giờ hiện đủ trong ảnh nhỏ (trước đây bị cắt) và mỗi cái đều có tên.
- **Trang phục bị cắt sai:** Thợ săn quỷ (và vài bộ khác) không còn bị cắt váy thành hình chữ nhật hay có mảnh rời bên cạnh; ảnh nhỏ sắc nét.
- **Gửi skin của bạn là một biểu mẫu trên web:** nút trong cửa hàng và trong «Tạo Capri của riêng bạn» mở trang để gửi bản vẽ kèm tên bạn; Emma chỉ cần duyệt.
- **Tài khoản lưu nhiều hơn:** các skin cộng đồng bạn đã thêm tự quay lại trên điện thoại mới, cùng tủ đồ và hiệu ứng.
- **✨ Tính năng mới**
- Các cài đặt mới giờ đi cùng tài khoản của bạn: chế độ Giáng sinh, đại từ và tính cách, tin tức trong ngày, ứng dụng nhạc và trình phát, giọng nói đám mây (dịch vụ, mô hình và giọng, không bao giờ gồm khóa) và Now Bar. Những thứ phụ thuộc vào từng điện thoại (ứng dụng đã chọn, Home Assistant, khóa, hiệu năng) vẫn ở lại trên máy đó.
- Giọng của cô ấy nói nhanh hơn: kết nối tới Fish Audio và ElevenLabs được mở khi AI đang viết, và câu tiếp theo được yêu cầu trong lúc câu hiện tại đang phát, không bị ngắt quãng.
- Chọn ứng dụng Capri được thông báo và bật Không làm phiền khi bạn muốn yên tĩnh.
- Nhập nhạc đã tải để yêu cầu bài hát theo tên và nghệ sĩ; nếu không có trong thư viện, Capri thử dịch vụ đã chọn.
- Capri có thể chọn mô hình cục bộ theo RAM và dung lượng còn trống.
- Kết nối YouTube Live bằng khóa của bạn để đọc chat; Twitch chỉ cần dán liên kết, không cần khóa; TikTok vẫn dùng màn hình.
- Thử trò chuyện liên tục trên Android; ngắt lời phụ thuộc tính năng khử tiếng vang của thiết bị.
- Tắt hoạt ảnh để Capri đứng yên mà vẫn dùng được hộp thoại và điều khiển.
- **Cửa hàng skin cộng đồng:** trong Tủ đồ của cô ấy, một nút mới mở các skin do cộng đồng làm. Mỗi skin ghi ai thiết kế và làm bằng AI hay vẽ tay, và bạn có thể thả tim. Sắp xếp theo được yêu thích nhất hoặc mới nhất. Chỉ hiện ảnh xem trước nhẹ: skin đầy đủ chỉ được tải khi bạn thêm, rồi nằm trong trang phục của cô ấy để mặc bất cứ lúc nào.
- Tăng cường xác minh bản cập nhật và mô hình giọng nói. Hãy ghép nối lại hook Termux một lần. Thống kê là tùy chọn và Ollama trên thiết bị khác dùng HTTPS.
- **Nhạc, nhận dạng giọng nói và cài đặt.** Thêm nhạc cục bộ hoặc kết nối Spotify Connect. Tìm trên TIDAL và Deezer. Capri chờ lâu hơn khi bạn ngắt lời và hỗ trợ tìm cài đặt.
- **Spotify kết nối được thật sự:** địa chỉ chuyển hướng giờ là `capri://spotify-callback` (Spotify từ chối địa chỉ cũ vì «không an toàn») và tự quay lại Capri. Hướng dẫn kết nối đã được thiết kế lại và thanh tab không còn che nữa.
- **Trình phát mới:** tab Nhạc giờ chỉ là trình phát (có khuôn mặt Capri), tải danh sách phát và bài đã thích của Spotify, điều khiển phản hồi tức thì. Khóa, kết nối và hướng dẫn nằm trong Cài đặt › Trình phát.
- **Nhạc kiểu Spotify, cùng Capri:** danh sách là những thẻ lớn có ảnh bìa, mở một danh sách để xem bài, chạm một bài sẽ mở trình phát lớn với cô ấy bên cạnh. «Đổi nhạc sang…» giờ dùng được bằng giọng nói và chat, và Spotify luôn phát trên thiết bị này, không phải thiết bị khác trong tài khoản.
- **Twitch trong chế độ phát trực tiếp:** dán liên kết kênh Twitch (không cần khóa) và Capri đọc chat. YouTube Live cũng được, với khóa của bạn.
- **Capri, trợ lý của bạn:** «tắt đèn», «bật quạt phòng khách», «đặt máy lạnh 22 độ», «mở rèm». Kết nối Home Assistant trong Cài đặt › Nhà thông minh (Alexa, Google Home, Hue, IKEA, Tuya và nhiều hơn nữa kết nối qua Home Assistant; không có đường mở nào khác). Token của bạn được niêm phong trên điện thoại.
- **Gọi bằng giọng nói:** «gọi cho mẹ», «gọi cho Ana», «gọi 555…». Cô ấy tìm tên trong danh bạ (nếu bạn cho phép ở Bạn › Danh bạ), bỏ qua lỗi nhận dạng và mở điện thoại với số đã nhập sẵn; bạn chỉ cần bấm gọi.
- **Báo thức và hẹn giờ bằng giọng nói:** «đặt báo thức lúc 7 giờ», «gọi tôi dậy lúc 6 giờ 30», «hẹn giờ 5 phút». Được đặt trong ứng dụng Đồng hồ của điện thoại, bằng 9 ngôn ngữ; gõ trong chat cũng được.
- **Tin trong ngày do cô ấy tự kể:** thỉnh thoảng, thay cho một câu nói ngẫu nhiên, Capri đọc to một tiêu đề trong ngày (Google News bằng ngôn ngữ của bạn, không cần tài khoản). Tắt trong Cài đặt › Tin tức trong ngày.
- **Hiểu lệnh của bạn tốt hơn nhiều:** nếu bộ nhận dạng viết sai động từ hoặc thêm một từ thừa ở đầu, Capri vẫn hiểu đúng ý. Cô ấy thử mọi phiên bản đã nghe và chọn bản là một lệnh; lệnh được xử lý ngay trên điện thoại, không qua AI. Lần đầu bật chế độ Giáng sinh, cô ấy nói «Giáng sinh vui vẻ, choom!».
- **Nhiều cách yêu cầu hơn:** tạm dừng, bài tiếp, âm lượng, tin tức và phát nhạc giờ cũng hiểu bằng tiếng Đức, Ý, Nhật, Việt và với «tôi muốn nghe…». Capri đưa cho bộ nhận dạng các từ lệnh của mình để nghe đúng hơn (chỉ từ cố định, không có gì của bạn).
- **Thời tiết, nói thành lời:** «thời tiết thế nào?», «mai có mưa không?» (Open-Meteo, không cần tài khoản); hãy nói «thành phố của tôi là…».
- **Hiểu bạn hơn:** bỏ qua «làm ơn», «bạn có thể…?», «này» và sửa tên bị nhận dạng sai (spoti fai, wasap, you tube…). Tiếng ồn không phải giọng nói sẽ không kích hoạt gì nữa.
- **Twitch không cần dịch vụ ngoài:** Capri kết nối ẩn danh, chỉ đọc, vào chat kênh của bạn.
- **Nhạc:** thanh đang phát có thể thu gọn và kéo đi (được ghi nhớ). Tùy chọn mới: YouTube Music, mở bài hát và phát ngay.
- **Nhạc giờ là một tab** của ứng dụng, như Chat hay Trò chơi, theo phong cách Capri: các tấm vát góc, nút vàng, bài đang phát trong khung cyan và sáng màu xanh lá trong danh sách. Tạo hoặc xóa danh sách không còn mở hộp thoại của hệ thống.
- **Cách cô ấy đối xử với bạn:** trong Bạn › Cách cô ấy đối xử với bạn, chọn đại từ (cô ấy, anh ấy, trung tính, chỉ tên hoặc không đoán) và tính cách: dịu dàng, mỉa mai, nhút nhát hay năng động. Cô ấy cũng biết chút về Cyberpunk: Edgerunners, nhưng chỉ nhắc khi bạn nhắc trước.
- **Claude (Anthropic)** giờ là một AI bạn có thể kết nối bằng khóa của mình.
- **Chạm hai lần để vuốt ve** và **Tạm nghỉ** trong menu nhanh: cô ấy đi 5, 15, 30 phút hoặc 1 giờ rồi tự quay lại.
- **Nhìn màn hình** dưới ô nhập chat, và thời gian chờ trước khi chụp lên tới 10 giây. Những gì cô ấy nói về màn hình của bạn nằm lại trong chat để bạn trả lời.
- **Ứng dụng của bạn:** chọn ứng dụng nhạc và video thay cho mặc định. «Đặt báo thức lúc 7 giờ» tạo lời nhắc. Nếu bạn nhiều ngày không nói chuyện, cô ấy hơi ghen khi bạn quay lại (tắt trong Bạn › Cách cô ấy đối xử với bạn).
- Chọn khoảng xem màn hình và livestream; AI miễn phí có khoảng tối thiểu 45 giây.
- Nói «nghe video này» và Capri sẽ nghe âm thanh đang phát trên điện thoại (YouTube, TikTok…) rồi kể lại nội dung. Cần Android 10 trở lên, quyền micro, quay màn hình và khóa Gemini; một số ứng dụng chặn việc ghi âm thanh của chúng.
- Nói «Capri, hát đi» và cô ấy sẽ hát một bài nhỏ của riêng mình để cổ vũ bạn.
- **ElevenLabs:** trong Cài đặt › Giọng đám mây, chọn Fish Audio hoặc ElevenLabs; dán khóa và ID một giọng trong tài khoản, cô ấy sẽ nói bằng giọng đó theo thời gian thực. Khóa ở lại trên điện thoại.
- **Chiếu sang màn hình khác:** kết nối TV hoặc màn hình, khuôn mặt cô ấy hiện toàn màn hình, cử động khi nói và hiển thị lời nói (Cài đặt › Chiếu sang màn hình khác).
- **Đọc thông báo thành tiếng:** trong cài đặt, Capri có thể nói thông báo từ ai hoặc đọc cả tin nhắn. Tắt cho đến khi bạn bật, theo bộ lọc ứng dụng và Không làm phiền.
- **Trò chuyện liên tục vững hơn:** dùng đầu vào «cuộc gọi» của điện thoại với khử vang và khử ồn, và tự kết thúc sau 3 phút im lặng.
- «Chuyển sang rung» và «âm thanh bình thường»: Capri đổi chuông điện thoại bằng giọng nói.
- **Cửa hàng cộng đồng:** có thêm ô tìm theo tên hoặc tác giả.
- **Chế độ Giáng sinh (tùy chọn):** tuyết rơi, dây đèn và những câu nói Giáng sinh của cô ấy. Sau khi cập nhật cô ấy sẽ hỏi bạn có muốn bật không; đổi trong Cài đặt › Cô ấy.
- **200 câu nói mới bằng giọng của cô ấy** (55 câu Giáng sinh, chỉ phát khi bật chế độ), bằng tiếng Tây Ban Nha và tiếng Anh. Capri tự tải khi bạn mở ứng dụng.
- **3 trò chơi nhỏ mới:** Hứng quà, Gộp số và Đua xúc xắc.
- **4 trang phục Giáng sinh** trong tủ đồ của cô ấy: áo len có mũ, tuần lộc, ông già Noel và kẹp hạt dẻ.
- **Chập mạch:** nói «Capri, chập mạch» và màn hình rung lên khi cô ấy nhảy qua bốn ứng dụng của bạn (không bao giờ là ngân hàng hay ví) rồi đưa bạn về màn hình chính.
- **Cài đặt và hiểu tệp:** chia sẻ (hoặc chọn bằng 📎 trong chat) một tệp APK và Capri cho bạn biết đó là ứng dụng gì, mới hay cũ và có quyền nào trông lạ không; trình cài đặt của Android mở ra để bạn xác nhận, cô ấy không bao giờ tự cài. Với tệp khác (zip, bộ cài…) cô ấy nói nó trông như gì và có an toàn không.
- **Chọn micro của bạn:** trong Cài đặt › Giọng nói › Đôi tai, bạn chọn tai cô ấy dùng micro tự động, micro điện thoại hay micro tai nghe (có dây, USB hoặc Bluetooth).
- **Kiểm tra ứng dụng:** nói «Capri, kiểm tra ứng dụng của mình» và cô ấy cho biết ứng dụng nào xin nhiều quyền nhạy cảm nhất (và cái nào không đến từ cửa hàng) để bạn xem lại. Cô ấy không phải phần mềm diệt virus và không xóa gì: bạn quyết định trong Cài đặt Android.
- **Ảnh trong chat:** nút 📷 ở tab Chat chụp một tấm ảnh ngay và gửi cho Capri: cô ấy cho bạn biết đó là gì, dịch chữ trên ảnh hoặc giúp với thứ bạn đưa cho cô ấy xem.
- **Khoanh để tìm (như Google Lens):** nói «Capri, khoanh để tìm» hoặc chạm ◯ dưới khung chat: màn hình đóng băng, bạn khoanh một thứ bằng ngón tay và Capri cho biết đó là gì (hoặc dịch chữ trên đó) hay gửi sang Google Lens.
- **Capri ngồi trong chat:** cô ấy ngồi trên thanh bạn gõ chữ, ở tab Chat.
- **Nói chuyện trực tiếp chỉ với một chạm:** nút 🎙 trong Chat cho phép bạn nói chuyện với Capri như đang gọi điện: cô ấy nghe mà không cần gọi tên, trả lời bằng giọng nói với câu ngắn, và bạn có thể ngắt lời.
- **Giọng cô ấy phát ở nơi bạn muốn:** trong Cài đặt › Giọng nói, chọn giọng phát tự động, qua loa điện thoại hoặc qua tai nghe.
- **Tự chọn Siêu nhẹ:** trên điện thoại rất yếu, “Tự động” sẽ tự chọn Siêu nhẹ lần đầu (đổi trong Cài đặt › Hiệu năng).
- **Lệnh luôn cập nhật:** danh sách những gì bạn có thể nhờ cô ấy giờ có các lệnh mới (khoanh để tìm, nghe video này, thời tiết, tin tức, báo thức, nhà, chập mạch…).
- **Hướng dẫn bản 1.13:** sau khi cập nhật, nó chỉ cho bạn nơi có điều mới.
- **Tần suất cô ấy xem màn hình, tùy bạn:** giờ bạn chọn được 10 giây, 20 giây, 30 giây, 45 giây, 1, 2, 3, 5, 10, 15 hoặc 30 phút hoặc 1 giờ (với AI miễn phí, tối thiểu 45 giây).

- **🎙️ GPT Live (giọng nói thời gian thực, dùng khóa của bạn)**: ở Cài đặt > Giọng > “GPT Live” thêm khóa OpenAI và nói chuyện với Capri bằng giọng nói theo thời gian thực, ngắt lời bất cứ lúc nào (hoặc nói “Capri, nói chuyện trực tiếp”). Chỉ bắt đầu khi bạn yêu cầu; khóa được lưu mã hóa trên điện thoại. ElevenLabs và Fish Audio giờ hiện rõ tên trong “Giọng trên đám mây”.
- **🗣️ Giọng bạn trên mọi điện thoại (tùy chọn):** ở Cài đặt > Đôi tai bật “Nhớ giọng tôi trên các điện thoại khác”: dấu giọng nói (chỉ là số, không bao giờ là bản ghi âm) đi cùng tài khoản và điện thoại khác nhận ra bạn ngay. Mặc định tắt. Và “Capri, giúp mình chơi” giờ sẽ xin lời khuyên về thứ cô ấy thấy trên màn hình (cô ấy chỉ khuyên, không chạm thay bạn).
- **🛠️ Đã sửa lỗi**
- Lại chạm được «Chấp nhận» ở quyền chụp màn hình: Capri tránh sang bên khi nó hiện ra.
- Biểu tượng của ứng dụng đã gỡ không còn lơ lửng trên màn hình.
- «Báo lỗi» không còn nói «hiện không thể» khi bộ đếm lỗi.
- Ứng dụng ít tự đóng hơn: nếu Android từ chối khởi động, nó thử cách khác và ghi lý do vào nhật ký.
- Capri thử dùng micrô tai nghe được kết nối và cập nhật chế độ nghe khi thiết bị đầu vào thay đổi.
- Giọng cục bộ loại bỏ mẫu không hợp lệ và âm thanh méo nặng trước khi phát.
- Fish kiểm tra từng câu trước khi phát và loại bỏ âm thanh hỏng hoặc méo nặng.

## 1.12.4

- **🛠️ Lỗi đã sửa**
- **Cài được trên nhiều điện thoại hơn:** đã sửa thông báo «Chưa cài đặt ứng dụng vì gói có vẻ không hợp lệ». Tệp của Capri giờ chỉ khoảng 55 MB thay vì 87, nên tải nhanh hơn và khó bị đứt giữa chừng hơn.
- **Cập nhật từ ứng dụng:** nếu mạng bị ngắt giữa chừng, việc tải sẽ tiếp tục từ chỗ đã dừng, và Capri kiểm tra tệp đã đầy đủ trước khi mở trình cài đặt. Không còn tải hai lần cùng lúc.

## 1.12.3

- **✨ Có gì mới**
- **Nút “Dán”:** ở mọi chỗ bạn nhập khóa (AI của bạn, Fish Audio) hay ID giọng, giờ có nút “Dán” bên cạnh để dán thứ bạn đã sao chép chỉ với một chạm.

## 1.12.2

- **🛠️ Lỗi đã sửa**
- **Ngôn ngữ:** khi kết nối AI hoặc lấy lại bản sao từ tài khoản, ứng dụng và Capri không còn tự đổi sang ngôn ngữ khác.
- **Cài đặt của bạn:** bản sao từ PC hoặc điện thoại khác không còn đổi kích thước, giọng nói hay chế độ của máy này, và những gì bạn lưu khi cô ấy đang khởi động không còn bị mất.
- **Chế độ DeX:** trên màn hình ngoài, Capri, các thẻ và khung chat của cô ấy giờ hiển thị kích thước bình thường (trước đây rất to).

## 1.12.1

- **🛠️ Lỗi đã sửa**
- **Tải giọng cô ấy:** các câu nói và hồ sơ giọng đã tải được trở lại (trước đây hiện «No se pudo: size»).
- **Câu bị cắt:** các câu đã ghi âm không còn mất phần đầu, và những câu nghe chưa đúng đã được ghi lại.
- **Hướng dẫn giọng nói:** thẻ không còn tràn khỏi màn hình hay che thứ nó chỉ cho bạn, và nút Quay lại sẽ đóng nó.

## 1.12.0

- **✨ Có gì mới**
- **Giọng trên mây của cô ấy (Fish Audio):** với khóa Fish Audio của bạn (mô hình miễn phí là đủ), cô ấy nói bằng giọng thật bằng tiếng Tây Ban Nha, Anh, Bồ Đào Nha và Nhật.
- **Biết giọng nào đang nói:** dưới mỗi câu trả lời, một màu cho bạn biết: xanh dương là đám mây, xanh lá là giọng của cô ấy trên điện thoại, vàng là câu thu sẵn và xám là giọng của điện thoại bạn.
- **Nói sớm hơn:** cô ấy bắt đầu nói khi vẫn đang viết câu trả lời.
- **«Này Capri» không tiếng bíp:** cô ấy nghe tên mình ngay trong điện thoại, không gửi gì lên mạng, và có thể học chỉ nghe lời bạn.
- **Tài khoản của bạn:** đăng nhập bằng Google hoặc email, đoạn chat, trí nhớ của cô ấy và cài đặt tự lưu và chuyển sang điện thoại khác của bạn.
- **Hồ sơ của bạn:** ảnh hoặc biểu tượng và tên của bạn, cả bên cạnh tin nhắn của bạn.
- **Hữu ích hơn:** gửi cho cô ấy PDF, Word hoặc âm thanh, hỏi bài hát đang phát là gì, nhờ trả lời tin nhắn, tin tức trong ngày hoặc tìm trong chat.
- **Chọn AI và mô hình:** lưu nhiều khóa và chọn mô hình cho từng khóa. Nếu một AI bị đầy, cô ấy tự chuyển sang AI khác.
- **Tab Chức năng:** chế độ ngủ, lịch học và những gì chăm sóc bạn, ở một chỗ. Phần cài đặt gọn gàng hơn.
- **Tạo Capri của riêng bạn:** tải thiết kế của cô ấy, vẽ trang phục và gửi từ Tùy chỉnh.
- **4 ngôn ngữ mới:** tiếng Việt, Nhật, Đức và Ý.
- **Và còn nữa:** hai widget, ba trò chơi nhỏ, lắc cô ấy là cô ấy chóng mặt, gương mặt mới khi xem điện thoại, và Emma trên TikTok và X.
- **🛠️ Lỗi đã sửa**
- **Micrô:** «Này Capri» giờ nghe được câu hỏi sau tên cô ấy, và nhường micrô khi gọi điện hoặc ghi âm tin nhắn thoại.
- **Giọng của cô ấy:** không còn im giữa chừng, câu thu sẵn phát lại được và nghe được trong bản quay màn hình.
- **Nếu giọng trên mây lỗi,** cô ấy báo lý do và tiếp tục bằng giọng khác.
- **Nhẹ hơn:** ít tốn pin và ít nóng hơn trên điện thoại đơn giản hoặc cũ.
- **Điện thoại 32-bit:** cài đặt được trở lại.
- **Trang phục và màn hình:** không còn tay đôi hay quần áo lẫn lộn, màn hình toàn phần được căn đúng.
